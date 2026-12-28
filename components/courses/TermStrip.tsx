import type { AttendanceSummary } from "@/lib/logic/attendance";
import styles from "./attendance.module.css";
import { plain } from "./words";

type Look = "attended" | "left" | "missed";

/** Above this many classes the holes would be too small to tell apart, and a bar says the same. */
const MOST_HOLES = 60;

/**
 * One class of the term, as a hole in the edge of a card: filled in when it was attended, cut open to the edge when it
 * was missed. All three looks are there and change places, so a new mark is seen to arrive.
 */
export function Hole({ look, mark }: { look: Look; mark?: string }) {
  return (
    <span className={styles.hole} data-look={look} data-mark={mark} aria-hidden="true">
      <svg viewBox="0 0 22 26">
        <circle className={styles.ring} cx="11" cy="14" r="5.5" />
        <circle className={styles.ink} cx="11" cy="14" r="7" />
        <path className={styles.tick} d="M7.6 14.2 10.2 16.8 14.6 11.6" />
        <path className={styles.notch} d="M2 -1.5 6.1 12.4A5 5 0 1 0 15.9 12.4L20 -1.5" />
      </svg>
    </span>
  );
}

/**
 * The whole term on one edge. Attended classes fill it from the left, missed ones open it from the right, and the flag
 * stands where the minimum is: the first must reach it, the second must not pass it. The open holes behind the flag
 * are the classes that can still be missed.
 */
export function TermStrip({ attendance }: { attendance: AttendanceSummary }) {
  const { attended, missed, effectivePlanned: all, required, minAttendance } = attendance;
  const flag = `${plain(minAttendance, 2)}%`;
  if (all === 0) return null;
  if (all > MOST_HOLES) {
    const share = (count: number) => `${(100 * count) / all}%`;
    return (
      <div className={styles.bar} aria-hidden="true">
        <svg>
          <rect width={share(attended)} height="100%" className={styles.barAttended} />
          <rect x={share(all - missed)} width={share(missed)} height="100%" className={styles.barMissed} />
        </svg>
        <svg className={styles.barFlag}>
          <line x1={share(required)} x2={share(required)} y1="0" y2="100%" />
          <text x={share(required)} dx={required > all * 0.8 ? -6 : 6} y="0.95em" textAnchor={required > all * 0.8 ? "end" : "start"}>
            {flag}
          </text>
        </svg>
      </div>
    );
  }
  return (
    <div className={styles.strip} aria-hidden="true">
      {Array.from({ length: all }, (_, i) => (
        <Hole
          key={i}
          look={i < attended ? "attended" : i >= all - missed ? "missed" : "left"}
          // The minimum lies behind the last class that has to be attended.
          mark={i === required - 1 ? flag : undefined}
        />
      ))}
    </div>
  );
}
