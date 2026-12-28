"use client";

import { CircleSlash } from "lucide-react";
import { useId, useState } from "react";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { StatusTag } from "@/components/ui/Status";
import { neededForTarget, type GradeComponentInput } from "@/lib/logic/grades";
import styles from "./calculator.module.css";

const LOWEST = 50;
const HIGHEST = 100;
const TENS = [50, 60, 70, 80, 90, 100];

/** The ruler under the slider: a line for every percent, longer at 5 and 10. */
const ruler = Array.from({ length: HIGHEST - LOWEST + 1 }, (_, i) => `M${i * 10} 0V${i % 10 === 0 ? 20 : i % 5 === 0 ? 14 : 8}`).join("");

/** The working calculator. It asks the app's own `neededForTarget()`, so the two can never disagree. */
export function Calculator({ parts }: { parts: readonly GradeComponentInput[] }) {
  const [target, setTarget] = useState(80);
  const id = useId();
  const result = neededForTarget(parts, target);
  const outOfReach = result.state === "out_of_reach";
  const shown = outOfReach ? result.bestPossible : result.state === "possible" ? result.neededDisplay : 0;

  return (
    <div className={styles.calculator}>
      <output htmlFor={id} className={styles.answer}>
        <span className={styles.before}>
          {outOfReach ? (
            <>
              <StatusTag tone="strong" icon={<CircleSlash />}>
                Out of reach.
              </StatusTag>{" "}
              The best possible is{" "}
            </>
          ) : (
            "You need an average of "
          )}
        </span>
        <span className={styles.number}>
          <RollingNumber value={shown} decimals={1} suffix="%" />
        </span>{" "}
        <span className={styles.after}>{outOfReach ? "" : `on the work that is left to finish with ${target}%.`}</span>
      </output>
      <div className={styles.control}>
        <div className={styles.controlTop}>
          <label htmlFor={id}>Try it: move the target</label>
          <span className={styles.value} aria-hidden="true">
            {target}%
          </span>
        </div>
        <input
          id={id}
          type="range"
          min={LOWEST}
          max={HIGHEST}
          step={1}
          value={target}
          aria-valuetext={`${target}%`}
          onChange={(event) => setTarget(event.currentTarget.valueAsNumber)}
          className={styles.slider}
        />
        <div className={styles.ruler} aria-hidden="true">
          <svg viewBox="0 0 500 20" preserveAspectRatio="none">
            <path d={ruler} />
          </svg>
          <div className={styles.tens}>
            {TENS.map((ten) => (
              <span key={ten}>{ten}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
