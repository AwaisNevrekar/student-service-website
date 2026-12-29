import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import { CoursePattern } from "@/components/ui/CoursePattern";
import { cx } from "@/components/ui/cx";
import { PanelLink } from "./PanelLink";
import styles from "./today.module.css";

export type RowProps = {
  /** The ruled first column: a time or a date. */
  lead?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  /** Buttons or a status. They stay pressable on their own. */
  trailing?: ReactNode;
  /** The whole row leads to a page, or opens the panel of an event here. */
  href?: string;
  eventId?: string;
  onOpen?: () => void;
  done?: boolean;
  /** A line under everything, the width of the row. */
  children?: ReactNode;
};

/** One line of the day card. As `RuledRow`, with a time column and with buttons that go under the text on a phone. */
export function Row({ lead, title, meta, trailing, href, eventId, onOpen, done = false, children }: RowProps) {
  // The time or the date is read after the name: a course can have two classes on one day.
  const leadId = useId();
  const described = lead === undefined ? undefined : leadId;
  return (
    <li className={cx(styles.row, lead !== undefined && styles.withLead, done && styles.done)}>
      {lead !== undefined ? <div id={leadId} className={styles.lead}>{lead}</div> : null}
      <div className={styles.text}>
        <p className={styles.title}>
          {eventId !== undefined ? (
            <PanelLink panel="event" id={eventId} describedBy={described} onOpen={onOpen} className={styles.link}>
              {title}
            </PanelLink>
          ) : href !== undefined ? (
            <Link href={href} aria-describedby={described} className={styles.link}>
              {title}
            </Link>
          ) : (
            title
          )}
        </p>
        {meta ? <div className={styles.meta}>{meta}</div> : null}
      </div>
      {trailing ? <div className={styles.end}>{trailing}</div> : null}
      <ChevronRight className={styles.go} aria-hidden="true" />
      {children}
    </li>
  );
}

/** The course's hatch and its code, or its full name when it has none. */
export function CourseTag({ course }: { course: { name: string; code: string; pattern: number } }) {
  return (
    <span className={styles.course}>
      <CoursePattern pattern={course.pattern} />
      <span>{course.code || course.name}</span>
    </span>
  );
}
