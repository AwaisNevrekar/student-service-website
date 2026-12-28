import { memo, type KeyboardEvent } from "react";
import { cx } from "@/components/ui/cx";
import { formatDate, weekdayOf } from "@/lib/logic";
import { ItemChip } from "./ItemChip";
import { NOTHING, type Days } from "./items";
import { DAY_NAMES, longDate } from "./range";
import styles from "./week.module.css";

export type WeekSheetProps = {
  /** Seven days. */
  dates: readonly string[];
  days: Days;
  today: string;
  selected: string;
  onSelect: (date: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
};

/** With so few lines the card still looks like a card, not like a strip. */
const FEWEST_LINES = 5;

/**
 * One week as a timetable: a column for each day, a ruled line for each time at which something starts. Hours in
 * which nothing starts take no room, so a class at 09:00 and a deadline at 23:59 are both in view. On a phone only
 * the seven days stay, and the chosen day's card below has the rest. The roles are written out, because the grid
 * layout makes some browsers forget that this is a table.
 */
export const WeekSheet = memo(function WeekSheet({ dates, days, today, selected, onSelect, onKeyDown }: WeekSheetProps) {
  const times = [...new Set(dates.flatMap((date) => (days.get(date) ?? NOTHING).map(({ start }) => start ?? "")))].sort();
  const blank = Math.max(0, FEWEST_LINES - times.length);
  return (
    <div className={cx(styles.sheet, "mat-card raise-m")}>
      <span className={styles.frameRoom} aria-hidden="true">
        <span className={styles.frame} data-col={dates.indexOf(selected)} />
      </span>
      <table role="table" className={styles.table}>
        <thead role="rowgroup">
          <tr role="row" className={styles.head}>
            <td role="cell" className={styles.corner} />
            {dates.map((date) => {
              const count = days.get(date)?.length ?? 0;
              return (
                <th key={date} role="columnheader" scope="col" className={styles.headCell}>
                  <button
                    type="button"
                    className={styles.day}
                    data-day={date}
                    aria-pressed={date === selected}
                    aria-current={date === today ? "date" : undefined}
                    aria-label={`${longDate(date)}${count === 0 ? "" : `, ${count} ${count === 1 ? "item" : "items"}`}`}
                    onClick={() => onSelect(date)}
                    onKeyDown={onKeyDown}
                  >
                    <span className={styles.name}>{(DAY_NAMES[weekdayOf(date)] ?? "").slice(0, 3)}</span>
                    <span className={styles.number}>{Number(date.slice(8))}</span>
                    <span className={styles.count}>{count > 0 ? count : ""}</span>
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody role="rowgroup" className={styles.body}>
          {times.map((time) => (
            <tr key={time} role="row" className={styles.line}>
              <th role="rowheader" scope="row" className={styles.time}>
                {time || "All day"}
              </th>
              {dates.map((date) => {
                const items = (days.get(date) ?? NOTHING).filter(({ start }) => (start ?? "") === time);
                return (
                  <td key={date} role="cell" className={styles.cell}>
                    {items.map((item) => (
                      <ItemChip key={item.id} item={item} look="slip" />
                    ))}
                  </td>
                );
              })}
            </tr>
          ))}
          {Array.from({ length: blank }, (_, i) => (
            <tr key={i} className={styles.line} aria-hidden="true">
              <th className={styles.time} />
              {dates.map((date) => (
                <td key={date} className={styles.cell} />
              ))}
            </tr>
          ))}
        </tbody>
        <caption className="sr-only">{`${formatDate(dates[0] ?? selected)} to ${formatDate(dates[6] ?? selected)}`}</caption>
      </table>
    </div>
  );
});
