/** Attendance maths, CONTRACT section 4.2. The threshold uses integers only. */

export interface AttendanceInput {
  plannedClasses: number;
  attendedBefore: number;
  missedBefore: number;
  attendedRecords: number;
  missedRecords: number;
  /** Percent, 0 to 100, up to 2 decimals. */
  minAttendance: number;
}

export type AttendanceStatus = "no_plan" | "below" | "done" | "at_limit" | "close" | "safe";

export interface AttendanceSummary extends AttendanceInput {
  /** P' = max(P, A + M) */
  effectivePlanned: number;
  /** A */
  attended: number;
  /** M */
  missed: number;
  held: number;
  classesLeft: number;
  required: number;
  maxMisses: number;
  canMiss: number;
  rateNow: number | null;
  bestCase: number | null;
  planExceeded: boolean;
  status: AttendanceStatus;
}

export function summariseAttendance(input: AttendanceInput): AttendanceSummary {
  const { plannedClasses, attendedBefore, attendedRecords, missedBefore, missedRecords, minAttendance } = input;
  const attended = attendedBefore + attendedRecords;
  const missed = missedBefore + missedRecords;
  const held = attended + missed;
  const effectivePlanned = Math.max(plannedClasses, held);
  const classesLeft = effectivePlanned - held;

  // ceil(P' * r / 100) with r in basis points, so 70% of 10 is 7 and never 8.
  const basisPoints = Math.round(minAttendance * 100);
  const required = Math.floor((effectivePlanned * basisPoints + 9999) / 10000);
  const maxMisses = effectivePlanned - required;
  const canMiss = Math.max(0, Math.min(maxMisses - missed, classesLeft));

  let status: AttendanceStatus = "safe";
  if (plannedClasses === 0) status = "no_plan";
  else if (missed > maxMisses) status = "below";
  else if (classesLeft === 0) status = "done";
  else if (canMiss === 0) status = "at_limit";
  else if (canMiss <= Math.max(1, Math.floor(maxMisses / 4))) status = "close";

  return {
    plannedClasses,
    attendedBefore,
    attendedRecords,
    missedBefore,
    missedRecords,
    minAttendance,
    effectivePlanned,
    attended,
    missed,
    held,
    classesLeft,
    required,
    maxMisses,
    canMiss,
    rateNow: held === 0 ? null : (100 * attended) / held,
    bestCase: effectivePlanned === 0 ? null : (100 * (effectivePlanned - missed)) / effectivePlanned,
    planExceeded: held > plannedClasses,
    status,
  };
}
