import { neededForTarget, type GradeSummary } from "@/lib/logic/grades";
import { Formula } from "./Formula";
import styles from "./course.module.css";
import type { Part } from "./partKinds";
import { counted, oneDecimal, plain } from "./words";

/** The sum with the student's own numbers, docs/ux/COPY.md 7.1. */
export function GradeSteps({ parts, grade, target }: { parts: readonly Part[]; grade: GradeSummary; target: number }) {
  if (grade.state === "no_components") return null;
  const total = plain(grade.weightsTotal, 2);
  const points = grade.earned / 100;
  const result = neededForTarget(parts, target);
  const wanted = (target * grade.weightsTotal) / 100;
  const missing = plain(Math.max(0, wanted - points));

  return (
    <ol className={styles.steps}>
      <li>Each part gives points: its average <Formula>×</Formula> the weight that is graded so far.</li>
      {grade.state === "graded" ? (
        <li>
          <ul>
            {parts.map((part, i) => {
              const { mean, gradedShare } = grade.components[i] ?? { mean: null, gradedShare: 0 };
              if (mean === null) return null;
              const counts = plain(part.weight * gradedShare);
              return (
                <li key={part.id}>
                  <b>{part.name}:</b> <Formula>{`${oneDecimal(mean)}% × ${counts} = ${oneDecimal((mean * part.weight * gradedShare) / 100)}`}</Formula>
                  {gradedShare < 1 ? (
                    <span className={styles.aside}>
                      {part.scores.length} of {counted(part.expectedCount, "score")} are in, so {counts} of its {plain(part.weight, 2)} counts now.
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </li>
      ) : null}
      {grade.state === "graded" ? (
        <li>
          <Formula>
            {`Together: ${plain(points)} points of ${plain(grade.graded)}. ${plain(points)} ÷ ${plain(grade.graded)} = ${oneDecimal(grade.current)}%`}
          </Formula>
        </li>
      ) : null}
      <li>
        For the target:{" "}
        <Formula>
          {[
            `${plain(target, 2)}% of ${total} is ${plain(wanted)} points. You have ${plain(points)}${result.state === "complete" ? "." : `, so you need ${missing} more.`}`,
            result.state === "possible" || result.state === "out_of_reach"
              ? ` ${plain(grade.remaining)} points are not graded yet. ${missing} ÷ ${plain(grade.remaining)} = ${oneDecimal(result.neededDisplay)}%`
              : "",
          ].join("")}
        </Formula>
      </li>
      <li>We calculate with exact numbers and round only what you see. The grade you need is rounded up.</li>
    </ol>
  );
}
