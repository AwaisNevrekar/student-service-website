import { cx } from "../ui/cx";
import styles from "./stamp.module.css";

export type StampMarkProps = {
  /** One short word: "Done", "Saved", "Sent". Printed as typed. */
  children: string;
  /** Second line, usually the date: "28 Dec 2026". */
  note?: string;
  size?: "s" | "m" | "l";
  /** Strikes in when it appears. Give it a new `key` to strike again. */
  animate?: boolean;
  className?: string;
};

const marks = { s: styles.markS, m: styles.markM, l: styles.markL };

/** The printed impression, for a success moment. Pair the large one with `DateStamp`'s `onStrike`. */
export function StampMark({ children, note, size = "m", animate = true, className }: StampMarkProps) {
  return (
    <span className={cx(styles.mark, marks[size], animate && styles.struck, className)}>
      <span className={styles.markWord}>{children}</span>
      {note ? <span className={styles.markNote}>{note}</span> : null}
    </span>
  );
}
