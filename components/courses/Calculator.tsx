"use client";

import { CircleCheck, CircleDashed, CircleMinus, CircleSlash, Target, TriangleAlert, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { toNumber, toText } from "@/components/forms/form";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { StatusTag, type StatusTone } from "@/components/ui/Status";
import { toast } from "@/components/ui/Toast";
import { useAsyncButton } from "@/components/ui/useAsyncButton";
import { api, type ApiFailure } from "@/lib/client/api";
import { forgetCourses } from "@/lib/client/courses";
import type { Course } from "@/lib/data/courses";
import { neededForTarget, type GradeSummary, type TargetResult } from "@/lib/logic/grades";
import { percentage } from "@/lib/schemas/courses";
import styles from "./calculator.module.css";
import type { Part } from "./partKinds";
import { WeightChart } from "./WeightChart";
import { oneDecimal, plain, roundDown1 } from "./words";

type Answer = {
  word: string;
  icon: LucideIcon;
  tone: StatusTone;
  /** The sentence of docs/ux/COPY.md 7.1, in three pieces: the number in the middle is set very large. */
  before: string;
  number: number | null;
  after: string;
  /** The whole sentence, for screen readers. */
  sentence: string;
};

function answerOf(result: TargetResult, hasScores: boolean, hasTarget: boolean): Answer {
  const target = `${plain(result.target, 2)}%`;
  switch (result.state) {
    case "no_components": {
      const before = "Add the parts of this grade first.";
      return { word: "Not set up", icon: CircleDashed, tone: "quiet", before, number: null, after: "", sentence: before };
    }
    case "possible": {
      const before = "You need an average of";
      const after = `on ${hasScores ? "the work that is left" : "every part"} to finish with ${target}.`;
      const sentence = `${before} ${oneDecimal(result.neededDisplay)}% ${after}`;
      return { word: "Within reach", icon: Target, tone: "normal", before, number: result.neededDisplay, after, sentence };
    }
    case "secured": {
      const number = roundDown1(result.guaranteed);
      const before = "You will finish with at least";
      const after = "even with 0 on the work that is left.";
      const sentence = `${before} ${oneDecimal(number)}%, ${after}`;
      return { word: "Already reached", icon: CircleCheck, tone: "normal", before, number, after, sentence };
    }
    case "out_of_reach": {
      const number = roundDown1(result.bestPossible);
      const before = "With 100% on all the work that is left, you would finish with";
      return { word: "Out of reach", icon: CircleSlash, tone: "strong", before, number, after: "", sentence: `${before} ${oneDecimal(number)}%.` };
    }
    case "complete": {
      const number = Number(oneDecimal(result.current));
      const before = "Everything is graded. You finished with";
      const after = result.met || !hasTarget ? "" : `Your target was ${target}.`;
      const sentence = `${before} ${oneDecimal(number)}%. ${after}`.trim();
      if (!hasTarget) return { word: "All graded", icon: CircleCheck, tone: "normal", before, number, after, sentence };
      return result.met
        ? { word: "Target met", icon: CircleCheck, tone: "normal", before, number, after, sentence }
        : { word: "Below target", icon: CircleMinus, tone: "strong", before, number, after, sentence };
    }
  }
}

const HIGHEST = 100;

export type CalculatorProps = {
  course: Course;
  parts: readonly Part[];
  grade: GradeSummary;
  /** What stands in the field. */
  typed: string;
  /** The last number in it that can be a target. */
  target: number;
  /** False while it is only the number the field starts with. */
  hasTarget: boolean;
  onType: (text: string) => void;
  /** This number is the course's target now. The page itself hears of it a moment later. */
  onKept: (target: number) => void;
};

/**
 * `What do I need?` It asks `neededForTarget()`, the function of the server and the tests, at every key and every
 * step of the slider. Nothing is sent before the student keeps the target.
 */
export function Calculator({ course, parts, grade, typed, target, hasTarget, onType, onKept }: CalculatorProps) {
  const id = useId();
  const router = useRouter();
  const save = useAsyncButton();
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  /** The scale starts at 0 only for someone whose own target is that low. */
  const [lowest] = useState(() => ((course.targetGrade ?? HIGHEST) < 50 ? 0 : 50));

  const result = neededForTarget(parts, target);
  const answer = answerOf(result, grade.state === "graded", hasTarget);
  const check = percentage.safeParse(toNumber(typed));
  const problem = check.success || typed.trim() === "" ? undefined : check.error.issues[0]?.message;
  const best = result.state === "out_of_reach" ? Math.floor(result.bestPossible + 1e-9) : null;
  const differs = check.success && target !== course.targetGrade;
  const away = !differs && save.state === "idle";

  // Both buttons go away when they have done their work. The slider shows the same number and takes the focus.
  const slider = useRef<HTMLInputElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (away && document.activeElement === keepButton.current) slider.current?.focus();
  }, [away]);

  const keep = (next: number) =>
    save.run(async () => {
      setFailure(null);
      const saved = await api("PATCH", `/api/courses/${course.id}`, { targetGrade: next }, { stay: true });
      if (!saved.ok) {
        setFailure(saved.error);
        return false;
      }
      onKept(next);
      forgetCourses();
      toast({ title: `Your target is ${plain(next, 2)}%.` });
      router.refresh();
      return true;
    });

  return (
    <section className={`${styles.pocket} mat-cloth`} data-theme="dark" aria-labelledby={`${id}-title`}>
      <div className={styles.inside}>
        <header className={styles.head}>
          <h2 id={`${id}-title`}>What do I need?</h2>
          <StatusTag tone={answer.tone} icon={<answer.icon />}>
            {answer.word}
          </StatusTag>
        </header>
        <Spoken text={`${answer.word}. ${answer.sentence}`} />
        <div className={styles.answer} data-state={result.state}>
          <p className={styles.before} aria-hidden="true">
            {answer.before}
          </p>
          <p className={styles.number} aria-hidden="true">
            {answer.number === null ? null : <RollingNumber value={answer.number} decimals={1} suffix="%" />}
          </p>
          <div className={styles.after}>
            {best === null ? (
              <p aria-hidden="true">{answer.after}</p>
            ) : (
              <Button
                size="s"
                onClick={() => {
                  slider.current?.focus();
                  onType(toText(best));
                  void keep(best);
                }}
              >
                Use {best}% as my target
              </Button>
            )}
          </div>
        </div>

        <div className={styles.control}>
          <div className={styles.controlTop}>
            <label htmlFor={`${id}-field`}>Target grade (%)</label>
            <span className={styles.well} data-invalid={problem ? "" : undefined}>
              <input
                id={`${id}-field`}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                maxLength={6}
                value={typed}
                aria-invalid={problem ? true : undefined}
                aria-describedby={`${id}-problem`}
                onChange={(event) => onType(event.target.value)}
              />
              <span aria-hidden="true">%</span>
            </span>
          </div>
          <input
            ref={slider}
            type="range"
            aria-label="Target grade (%)"
            min={lowest}
            max={HIGHEST}
            step={1}
            value={Math.max(lowest, Math.min(HIGHEST, target))}
            aria-valuetext={`${plain(target, 2)}%`}
            onChange={(event) => onType(event.target.value)}
            className={styles.slider}
          />
          <Ruler lowest={lowest} />
          <div className={styles.keep}>
            <p id={`${id}-problem`} role="status">
              {problem ? (
                <>
                  <TriangleAlert aria-hidden="true" />
                  {problem}
                </>
              ) : null}
            </p>
            {check.success && away ? <p className={styles.kept}>Your target is {plain(target, 2)}%.</p> : null}
            <Button
              ref={keepButton}
              size="s"
              state={save.state}
              className={styles.keepButton}
              data-away={away ? "" : undefined}
              onClick={() => void keep(target)}
            >
              Save as my target
            </Button>
          </div>
        </div>
        {failure ? <FormError error={failure} /> : null}
        {grade.state === "no_components" ? null : <WeightChart parts={parts} grade={grade} result={result} />}
      </div>
    </section>
  );
}

/** A line for every step of the scale, longer at each half and each whole ten. */
function Ruler({ lowest }: { lowest: number }) {
  const span = HIGHEST - lowest;
  const step = span / 50;
  const tens = Array.from({ length: span / 10 + 1 }, (_, i) => lowest + i * 10);
  const lines = Array.from({ length: 51 }, (_, i) => {
    const value = lowest + i * step;
    return `M${i * 10} 0V${value % 10 === 0 ? 20 : value % 5 === 0 ? 14 : 8}`;
  }).join("");
  return (
    <div className={styles.ruler} aria-hidden="true">
      <svg viewBox="0 0 500 20" preserveAspectRatio="none">
        <path d={lines} />
      </svg>
      <div className={styles.tens} data-close={span > 50 ? "" : undefined}>
        {tens.map((ten) => (
          <span key={ten}>{ten}</span>
        ))}
      </div>
    </div>
  );
}

const SILENCE_MS = 700;

/** The answer for screen readers, once the student stops typing or moving the slider. */
function Spoken({ text }: { text: string }) {
  const [said, setSaid] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSaid(text), SILENCE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return (
    <p className="sr-only" role="status">
      {said}
    </p>
  );
}
