"use client";

import styles from "@/components/courses/course.module.css";
import { TryAgain } from "@/components/shell/TryAgain";
import { BandNumber } from "@/components/stamp/BandNumber";

/** The card of `MissingCourse`, with bands that show no number. */
export default function CourseError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className={`${styles.missing} mat-card raise-l`}>
      <div className={`${styles.missingNumber} enter-settle`}>
        <BandNumber digits="---" />
      </div>
      <div role="alert" className={`${styles.missingText} enter-rise enter-1`}>
        <h1 tabIndex={-1}>We could not load this course.</h1>
        <p>Check your connection and try again.</p>
        <TryAgain retry={retry} size="l" />
      </div>
    </div>
  );
}
