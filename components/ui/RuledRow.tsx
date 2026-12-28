import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "./cx";
import styles from "./surface.module.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type RuledRowProps = {
  as?: "li" | "div";
  title: ReactNode;
  /** Small line under the title: course code, place, time. */
  meta?: ReactNode;
  /** The ruled first column, usually `<DateCell date="2026-12-28" />`. */
  lead?: ReactNode;
  /** Status, checkbox or menu at the end. Stays clickable on its own. */
  trailing?: ReactNode;
  /** Makes the whole row a link and adds an arrow. */
  href?: string;
  /** Rules the title through. */
  done?: boolean;
  className?: string;
};

/** One line of a library card. Put rows in a `<ul>` inside a `Card pad="none"`. */
export function RuledRow({ as: Tag = "li", title, meta, lead, trailing, href, done = false, className }: RuledRowProps) {
  return (
    <Tag className={cx(styles.row, lead !== undefined && styles.withLead, href !== undefined && styles.rowGo, done && styles.rowDone, className)}>
      <div className={styles.rowGrid}>
        {lead !== undefined ? <div className={styles.lead}>{lead}</div> : null}
        <div className={styles.rowBody}>
          <div className={styles.rowTitle}>
            {href !== undefined ? (
              <Link href={href} className={styles.rowLink}>
                {title}
              </Link>
            ) : (
              title
            )}
          </div>
          {meta ? <div className={styles.rowMeta}>{meta}</div> : null}
        </div>
        {trailing ? <div className={styles.rowEnd}>{trailing}</div> : null}
        {href !== undefined ? <ChevronRight className={styles.arrow} aria-hidden="true" /> : null}
      </div>
    </Tag>
  );
}

/** Day over month, for the date column. `date` is a local `YYYY-MM-DD`. */
export function DateCell({ date }: { date: string }) {
  const [, month = "1", day = "1"] = date.split("-");
  return (
    <time dateTime={date} className="grid justify-items-center">
      <span className={styles.day}>{Number(day)}</span>
      <span className={styles.month}>{MONTHS[Number(month) - 1]}</span>
    </time>
  );
}
