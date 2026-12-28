"use client";

import { useEffect, useRef } from "react";
import type { GradeSummary, TargetResult } from "@/lib/logic/grades";
import styles from "./calculator.module.css";
import type { Part } from "./partKinds";

/** The pixels of the picture on a narrow phone and in a wide pocket, and what a letter takes. */
const ROOMS = [["narrow", 270], ["wide", 360]] as const;
const LETTER = 7;

const shortened = (name: string, pixels: number): string => {
  const room = Math.floor((pixels - 4) / LETTER);
  if (name.length <= room) return name;
  return room >= 4 ? `${name.slice(0, room - 1).trimEnd()}…` : "";
};

/**
 * The sum as a picture. Each part is as wide as its weight and filled as high as its average, so the area is the points.
 * The open part of it is what is left, and the hatch rises to the average that is needed there: more target, more hatch.
 * Decoration for the words above it. Widths are SVG attributes; the level moves by transform.
 */
export function WeightChart({ parts, grade, result }: { parts: readonly Part[]; grade: GradeSummary; result: TargetResult }) {
  const root = useRef<HTMLDivElement>(null);
  const total = grade.weightsTotal;
  // More than full marks are possible, and then the scale goes further up.
  const top = Math.max(100, ...grade.components.map(({ mean }) => mean ?? 0));
  const level =
    result.state === "possible" ? result.needed : result.state === "out_of_reach" ? 100 : 0;
  const target = result.target;

  useEffect(() => {
    root.current?.style.setProperty("--level", String(level / top));
    root.current?.style.setProperty("--goal", String(target / top));
  }, [level, target, top]);

  const columns = parts.map((part, i) => {
    const { mean, gradedShare } = grade.components[i] ?? { mean: null, gradedShare: 0 };
    const before = parts.slice(0, i).reduce((sum, { weight }) => sum + weight, 0);
    const share = part.weight / total;
    return { id: part.id, name: part.name, mean, gradedShare, x: (100 * before) / total, width: 100 * share };
  });

  return (
    <div ref={root} className={styles.chart} aria-hidden="true">
      <div className={styles.plot}>
        <svg className={styles.columns}>
          <defs>
            <pattern id="needed-hatch" width="8" height="8" patternUnits="userSpaceOnUse">
              <path d="M-2 2 2-2M0 8 8 0M6 10 10 6" />
            </pattern>
          </defs>
          {columns.map(({ id, mean, gradedShare, x, width }) => (
            <svg key={id} x={`${x}%`} width={`${width}%`} height="100%">
              {gradedShare < 1 ? (
                <svg x={`${100 * gradedShare}%`} width={`${100 * (1 - gradedShare)}%`} height="100%">
                  <g className={styles.level}>
                    <rect width="100%" height="100%" className={styles.needed} />
                    <rect width="100%" height="3" className={styles.surface} />
                  </g>
                </svg>
              ) : null}
              {mean === null ? null : (
                <rect
                  y={`${100 * (1 - mean / top)}%`}
                  width={`${100 * gradedShare}%`}
                  height={`${(100 * mean) / top}%`}
                  className={styles.earned}
                />
              )}
              {x > 0 ? <rect width="2" height="100%" className={styles.wall} /> : null}
            </svg>
          ))}
          <g className={styles.goal}>
            <rect width="100%" height="100%" className={styles.goalBox} />
            <line x1="0" x2="100%" y1="1" y2="1" className={styles.halo} />
            <line x1="0" x2="100%" y1="1" y2="1" />
          </g>
        </svg>
      </div>
      <svg className={styles.names}>
        {columns.map(({ id, name, x, width }) => (
          <svg key={id} x={`${x}%`} width={`${width}%`} height="100%">
            {ROOMS.map(([room, pixels]) => (
              <text key={room} data-room={room} x="50%" y="1.05em">
                {shortened(name, (width * pixels) / 100)}
              </text>
            ))}
          </svg>
        ))}
      </svg>
      <ul className={styles.legend}>
        <li>
          <i data-look="earned" />
          Scores
        </li>
        <li>
          <i data-look="needed" />
          Needed
        </li>
        <li>
          <i data-look="goal" />
          Target
        </li>
      </ul>
    </div>
  );
}
