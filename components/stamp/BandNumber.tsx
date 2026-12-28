"use client";

import { useId, useRef } from "react";
import { cx } from "../ui/cx";
import { Band } from "./Band";
import styles from "./stamp.module.css";
import { useLean } from "./useLean";

const MARKS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "–"];

export type BandNumberProps = {
  /** Digits, or "-" for a band that shows no number. */
  digits: string;
  className?: string;
};

/** A giant number set on the stamp's own bands, for the 404 and error pages. Decoration: each band turns
    and rolls back. The page's heading says what happened. */
export function BandNumber({ digits, className }: BandNumberProps) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  useLean(root, true, 3, 18);
  const all = [...digits];
  const width = all.length * 258 + 34;
  return (
    <div ref={root} className={cx(styles.stamp, styles.plate, className)} aria-hidden="true">
      <div className={styles.body}>
        <svg className={styles.art} viewBox={`0 0 ${width} 470`}>
          <defs>
            <linearGradient id={`${id}curve`} x2="0" y2="1">
              <stop offset="0" className={styles.dark} stopOpacity="0.94" />
              <stop offset="0.14" className={styles.dark} stopOpacity="0.56" />
              <stop offset="0.34" className={styles.dark} stopOpacity="0.08" />
              <stop offset="0.44" className={styles.light} stopOpacity="0.28" />
              <stop offset="0.6" className={styles.dark} stopOpacity="0" />
              <stop offset="0.84" className={styles.dark} stopOpacity="0.5" />
              <stop offset="1" className={styles.dark} stopOpacity="0.95" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width={width - 8} height="462" rx="44" className={styles.recess} />
          {all.map((digit, i) => (
            <Band
              key={i}
              entries={MARKS}
              joined
              index={digit === "-" ? 10 : Number(digit)}
              x={21 + i * 258}
              y={20}
              width={250}
              height={430}
              textWidth={186}
              fontSize={272}
              step={1.14}
              live
            />
          ))}
          <rect x="21" y="20" width={width - 42} height="430" fill={`url(#${id}curve)`} pointerEvents="none" />
        </svg>
      </div>
    </div>
  );
}
