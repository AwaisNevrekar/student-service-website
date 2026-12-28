import type { AttendanceSummary } from "@/lib/logic/attendance";
import styles from "./course.module.css";
import { Formula } from "./Formula";
import { counted, oneDecimal, plain } from "./words";

/** The sum with the student's own numbers, docs/ux/COPY.md 7.2. */
export function AttendanceSteps({ attendance }: { attendance: AttendanceSummary }) {
  const { attended, bestCase, canMiss, classesLeft, effectivePlanned: all, held, maxMisses, minAttendance, missed, rateNow, required } = attendance;
  const r = plain(minAttendance, 2);
  const exact = (all * Math.round(minAttendance * 100)) / 10_000;
  const spare = maxMisses - missed;

  return (
    <ol className={styles.steps}>
      <li>
        <Formula>
          {`You must attend at least ${r}% of ${all} classes = ${plain(exact, 2)}${exact === required ? "" : `, rounded up to ${required}`}.`}
        </Formula>
      </li>
      <li>
        <Formula>{`So the most you can miss in the whole term is ${all} − ${required} = ${maxMisses}.`}</Formula>
      </li>
      <li>
        <Formula>
          {spare < 0
            ? `You missed ${missed}. That is ${-spare} over ${maxMisses}.`
            : `You missed ${missed}. ${maxMisses} − ${missed} = ${spare} more.`}
        </Formula>
        {spare >= 0 && canMiss < spare ? (
          <span>
            {" "}
            Only {counted(classesLeft, "class is", "classes are")} left, so the most you can still miss is {classesLeft}.
          </span>
        ) : null}
      </li>
      <li>
        <Formula>
          {`${rateNow === null ? "" : `Attendance so far: ${attended} of ${held} = ${oneDecimal(rateNow)}%. `}The best you can still finish with: ${oneDecimal(bestCase ?? 0)}%.`}
        </Formula>
      </li>
      <li>Your university keeps the official count. If the numbers differ, theirs is the one that counts.</li>
    </ol>
  );
}
