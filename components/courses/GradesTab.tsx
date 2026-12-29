"use client";

import { CircleDashed, Plus, TriangleAlert } from "lucide-react";
import { useCallback, useState } from "react";
import { toText, toNumber } from "@/components/forms/form";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Disclosure } from "@/components/ui/Disclosure";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { StatusTag } from "@/components/ui/Status";
import { openPanel } from "@/lib/client/panel";
import type { CourseDetail } from "@/lib/data/courses";
import type { GradeSummary } from "@/lib/logic/grades";
import { percentage } from "@/lib/schemas/courses";
import { Calculator } from "./Calculator";
import styles from "./grades.module.css";
import { GradeSteps } from "./GradeSteps";
import { KIND_NAMES, STARTERS } from "./partKinds";
import { openWith } from "./panelStart";
import { Parts } from "./Parts";
import { NO_GRADE, oneDecimal, plain } from "./words";

/** Where the calculator starts when the course has no target yet. */
const USUAL_TARGET = 80;

export function GradesTab({ detail }: { detail: CourseDetail }) {
  const { course, components, grade } = detail;
  const saved = course.targetGrade;

  // What is typed, and the last number in it that can be a target. The answer always belongs to the second.
  const [typed, setTyped] = useState(toText(saved ?? USUAL_TARGET));
  const [target, setTarget] = useState(saved ?? USUAL_TARGET);
  const [known, setKnown] = useState(saved);
  /** Kept with the calculator, and not back from the server yet. */
  const [kept, setKept] = useState<readonly number[]>([]);
  const change = useCallback((text: string) => {
    setTyped(text);
    const answer = percentage.safeParse(toNumber(text));
    if (answer.success) setTarget(answer.data);
  }, []);
  if (known !== saved) {
    setKnown(saved);
    const mine = saved === null ? -1 : kept.indexOf(saved);
    setKept(mine === -1 ? [] : kept.slice(mine + 1));
    // Changed in the course form, or in another tab. A number from here is in the field already, or the student has moved on.
    if (saved !== null && mine === -1) change(toText(saved));
  }

  const empty = grade.state === "no_components";
  return (
    <div className={styles.grades} data-empty={empty ? "" : undefined} data-has-parts={empty ? undefined : ""}>
      <div className={styles.side}>
        <GradeSlip grade={grade} />
        <Calculator
          course={course}
          parts={components}
          grade={grade}
          typed={typed}
          target={target}
          hasTarget={saved !== null || target !== USUAL_TARGET}
          onType={change}
          onKept={(number) => setKept((before) => [...before, number])}
        />
      </div>
      <div className={styles.main}>
        {empty ? (
          <Starters />
        ) : (
          <>
            <WeightsLine total={grade.weightsTotal} />
            <Parts parts={components} grade={grade} />
            <Card raise="s" pad="none">
              <div className={styles.steps}>
                <Disclosure summary="How we work it out">
                  <GradeSteps parts={components} grade={grade} target={target} />
                </Disclosure>
              </div>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}

/** The card in the pocket: how it stands now. */
function GradeSlip({ grade }: { grade: GradeSummary }) {
  return (
    <section className={`${styles.slip} mat-card`} data-theme="light" aria-labelledby="current-grade">
      <div className={styles.slipText}>
        <h2 id="current-grade">Current grade</h2>
        {grade.state === "graded" ? (
          <p>From the {plain(grade.graded)}% of the course that is graded so far.</p>
        ) : grade.state === "no_scores" ? (
          <p>Your grade shows here after the first score.</p>
        ) : null}
      </div>
      {grade.state === "graded" ? (
        <p className={styles.current}>
          <RollingNumber value={Number(oneDecimal(grade.current))} decimals={1} suffix="%" />
        </p>
      ) : (
        <StatusTag tone="quiet" icon={<CircleDashed />}>
          {NO_GRADE[grade.state]}
        </StatusTag>
      )}
    </section>
  );
}

/** Says it when the weights are not 100 together. It never blocks anything. */
function WeightsLine({ total }: { total: number }) {
  if (Math.abs(total - 100) < 0.005) return null;
  const sum = plain(total, 2);
  return (
    <p className={`${styles.weights} mat-sunken`}>
      <TriangleAlert aria-hidden="true" />
      <span>
        Your weights add up to {sum}%.{" "}
        {total < 100 ? "Add the missing part when you know it." : "Check them with your course outline."} Until then we work with {sum}%.
      </span>
    </p>
  );
}

function Starters() {
  return (
    <Card raise="l" pad="l" stack>
      <div className={styles.starters}>
        <h2>What is this grade made of?</h2>
        <p>Add each part and its weight. You can find them in your course outline.</p>
        <ul>
          {STARTERS.map((kind) => (
            <li key={kind}>
              <button type="button" className={`${styles.starter} mat-card`} onClick={() => openWith({ add: "component" }, { kind })}>
                <Plus aria-hidden="true" />
                {KIND_NAMES[kind]}
              </button>
            </li>
          ))}
        </ul>
        <Button variant="accent" size="l" onClick={() => openPanel({ add: "component" })}>
          Add a part
        </Button>
      </div>
    </Card>
  );
}
