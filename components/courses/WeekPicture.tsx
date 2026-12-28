import { CoursePattern } from "@/components/ui/CoursePattern";
import type { Meeting } from "@/lib/data/courses";
import { formatMinute } from "@/lib/logic";
import styles from "./timetable.module.css";
import type { OtherClass } from "./TimetableTab";
import { shortDay } from "./words";

const HOUR = 60;
/** Pixels for an hour. */
const TALL = 46;
/** At least six hours, so one class does not fill the picture. */
const SHORTEST_DAY = 6 * HOUR;

/**
 * The week as a picture: this course in its own hatch, the student's other classes in outline round it.
 * The list beside it says the same in words, so this is not read out. Places are SVG attributes.
 */
export function WeekPicture({ week, pattern, mine, others }: {
  week: readonly number[];
  pattern: number;
  mine: readonly Meeting[];
  others: readonly OtherClass[];
}) {
  const all = [...mine, ...others];
  const first = Math.floor(Math.min(...all.map(({ startMinute }) => startMinute)) / HOUR) * HOUR;
  const last = Math.ceil(Math.max(...all.map(({ endMinute }) => endMinute)) / HOUR) * HOUR;
  const from = Math.max(0, Math.min(first, 24 * HOUR - SHORTEST_DAY));
  const to = Math.min(24 * HOUR, Math.max(last, from + SHORTEST_DAY));
  const hours = Array.from({ length: (to - from) / HOUR + 1 }, (_, i) => from + i * HOUR);
  const down = (minute: number) => ((minute - from) / HOUR) * TALL;
  const height = down(to);
  const box = ({ weekday, startMinute, endMinute }: Pick<Meeting, "weekday" | "startMinute" | "endMinute">) => ({
    x: `${(week.indexOf(weekday) * 100) / 7}%`,
    y: down(startMinute),
    width: `${100 / 7}%`,
    height: Math.max(12, down(endMinute) - down(startMinute)),
  });

  return (
    <div className={`${styles.picture} mat-cloth raise-m`} data-theme="dark" aria-hidden="true">
      <div className={styles.names}>
        {week.map((day) => (
          <span key={day} data-on={mine.some(({ weekday }) => weekday === day) ? "" : undefined}>
            {shortDay(day)}
          </span>
        ))}
      </div>
      <svg className={styles.hours} height={height + 14}>
        {hours.map((minute) => (
          <text key={minute} x="100%" y={down(minute) + 12}>
            {formatMinute(minute)}
          </text>
        ))}
      </svg>
      <svg className={styles.days} height={height + 14}>
        <svg y="7" height={height} className={styles.sheet}>
          {hours.map((minute) => (
            <line key={minute} x1="0" x2="100%" y1={down(minute)} y2={down(minute)} />
          ))}
          {week.slice(1).map((day, i) => (
            <line key={day} x1={`${((i + 1) * 100) / 7}%`} x2={`${((i + 1) * 100) / 7}%`} y1="0" y2="100%" className={styles.wall} />
          ))}
          {others.map((one) => (
            <svg key={one.id} {...box(one)} className={styles.other}>
              <rect width="100%" height="100%" rx="6" />
              {one.code ? (
                <text x="10" y="20">
                  {one.code}
                </text>
              ) : null}
            </svg>
          ))}
          {mine.map((one) => (
            <svg key={one.id} {...box(one)} className={styles.mine}>
              <rect width="100%" height="100%" rx="6" className={styles.paper} />
              <CoursePattern pattern={pattern} size="fill" />
              <rect width="100%" height="100%" rx="6" className={styles.edge} />
            </svg>
          ))}
        </svg>
      </svg>
    </div>
  );
}
