import { CalendarSearch } from "lucide-react";
import { memo, type ReactNode } from "react";
import { cx } from "@/components/ui/cx";
import { MONTHS, relativeDayLabel, weekdayOf, zonedTimeToUtc } from "@/lib/logic";
import styles from "./agenda.module.css";
import { ItemRow } from "./ItemRow";
import { NOTHING, type Days } from "./items";
import { DAY_NAMES, longDate } from "./range";

export type AgendaSheetProps = {
  /** 28 days. */
  dates: readonly string[];
  days: Days;
  today: string;
  /** What stands there when no day has anything. */
  empty: string;
  hint?: string;
  /** `Show the next 4 weeks`, or the way out of an empty list. */
  more: ReactNode;
};

/** "Today", "Tomorrow", "in 3 days", from two dates without a clock. */
const relative = (date: string, today: string): string =>
  relativeDayLabel(zonedTimeToUtc(date, 0, "UTC"), zonedTimeToUtc(today, 0, "UTC"), "UTC");

/** Four weeks as one list, with the day as the date column of the card. Days with nothing on them are left out. */
export const AgendaSheet = memo(function AgendaSheet({ dates, days, today, empty, hint, more }: AgendaSheetProps) {
  const full = dates.filter((date) => days.has(date));
  return (
    <div className={cx(styles.sheet, "mat-card raise-m")}>
      {full.length === 0 ? (
        <div className={styles.empty}>
          <CalendarSearch aria-hidden="true" />
          <h2 tabIndex={-1} className="text-xl">
            {empty}
          </h2>
          {hint ? <p className={styles.hint}>{hint}</p> : null}
        </div>
      ) : (
        full.map((date) => (
          <section key={date} className={styles.group} aria-labelledby={`agenda-${date}`}>
            <div className={styles.date}>
              <h2 id={`agenda-${date}`} tabIndex={-1} aria-label={longDate(date)} className={styles.when}>
                <span>{(DAY_NAMES[weekdayOf(date)] ?? "").slice(0, 3)}</span>
                <span className={styles.number} data-today={date === today ? "" : undefined}>
                  {Number(date.slice(8))}
                </span>
                <span>{MONTHS[Number(date.slice(5, 7)) - 1]}</span>
              </h2>
              <p className={styles.relative}>{relative(date, today)}</p>
            </div>
            <ul className={styles.rows}>
              {(days.get(date) ?? NOTHING).map((item) => (
                <ItemRow key={item.id} item={item} canMark={date <= today} />
              ))}
            </ul>
          </section>
        ))
      )}
      <div className={styles.foot}>{more}</div>
    </div>
  );
});
