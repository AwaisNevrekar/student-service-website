import type { ReactNode } from "react";
import { cx } from "@/components/ui/cx";
import { Loading, Skeleton } from "@/components/ui/States";
import type { Day } from "./load";
import styles from "./today.module.css";

export type SectionProps = { day: Day; timezone: string };

/** One part of the day card or of the cover beside it. */
export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`} className={styles.section}>
      <h2 id={`${id}-title`} className={styles.heading}>
        {title}
      </h2>
      {children}
    </section>
  );
}

type BonesProps = {
  rows: number;
  /** The first column. */
  lead?: boolean;
  /** Something at the end, as wide as a button. */
  end?: boolean;
  /** A grade row has a ruler, a warning has a sentence of two lines. */
  kind?: "row" | "grade" | "warning";
};

function Bones({ rows, lead = false, end = false, kind = "row" }: BonesProps) {
  return (
    <ul className={styles.rows} aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className={cx(styles.row, lead && styles.withLead)}>
          {lead ? (
            <div className={styles.lead}>
              <Skeleton shape="block" className="h-9 w-10" />
            </div>
          ) : null}
          <div className={styles.text}>
            <Skeleton className={i % 2 === 0 ? "w-3/5" : "w-2/5"} />
            {kind === "row" ? <Skeleton className="w-1/2 text-s" /> : null}
          </div>
          {end ? (
            <div className={styles.end}>
              <Skeleton shape="block" className="h-10 w-32 rounded-pill" />
            </div>
          ) : null}
          {kind === "grade" ? (
            <div className={styles.scale}>
              <Skeleton className="w-full text-s" />
            </div>
          ) : null}
          {kind === "warning" ? (
            <div className={styles.sentence}>
              <Skeleton className="w-11/12" />
              <Skeleton className="w-2/5" />
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** The shape of a usual day, with the real headings, so that nothing jumps when the rows arrive. */
export const waiting = {
  classes: (
    <Section id="classes" title="Classes and events">
      <Loading label="Loading your day">
        <Bones rows={3} lead end />
      </Loading>
    </Section>
  ),
  deadlines: (
    <Section id="deadlines" title="Next deadlines">
      <Bones rows={5} lead end />
    </Section>
  ),
  attendance: (
    <Section id="attendance" title="Attendance warnings">
      <Bones rows={2} kind="warning" />
    </Section>
  ),
  grades: (
    <Section id="grades" title="Grades">
      <Bones rows={4} kind="grade" />
    </Section>
  ),
  activities: (
    <Section id="activities" title="Recent activities">
      <Bones rows={3} />
    </Section>
  ),
};
