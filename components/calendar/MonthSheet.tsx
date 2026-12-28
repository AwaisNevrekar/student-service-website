import { memo, type KeyboardEvent } from "react";
import { cx } from "@/components/ui/cx";
import { weekdayOf } from "@/lib/logic/time";
import { ItemChip } from "./ItemChip";
import { NOTHING, type Days } from "./items";
import styles from "./month.module.css";
import { DAY_NAMES, longDate, monthTitle } from "./range";

export type MonthSheetProps = {
  /** 42 days, the first one on the first day of the week. */
  dates: readonly string[];
  /** Any day of the month that is shown. */
  month: string;
  days: Days;
  today: string;
  selected: string;
  /** The one day the Tab key stops at. */
  stop: string;
  onSelect: (date: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
};

/** How many items a day can show, by the height of the window. The style sheet picks one. */
const SHOWN = [2, 3, 4] as const;

/** `3 items`. The number alone is what a phone shows. */
const countWords = (count: number): string => (count === 0 ? "" : `, ${count} ${count === 1 ? "item" : "items"}`);

/**
 * One month as a card: six ruled weeks, always, so that no month moves what stands below it. A real date grid for
 * the keyboard and for screen readers. The frame round the selected day glides from day to day.
 */
export const MonthSheet = memo(function MonthSheet({ dates, month, days, today, selected, stop, onSelect, onKeyDown }: MonthSheetProps) {
  const at = dates.indexOf(selected);
  return (
    <div className={cx(styles.sheet, "mat-card raise-m")} role="grid" aria-label={monthTitle(month)} onKeyDown={onKeyDown}>
      <div role="row" className={styles.names}>
        {dates.slice(0, 7).map((date) => {
          const name = DAY_NAMES[weekdayOf(date)] ?? "";
          return (
            <span key={date} role="columnheader" aria-label={name} className={styles.name}>
              {name.slice(0, 3)}
            </span>
          );
        })}
      </div>
      <div role="rowgroup" className={styles.weeks}>
        {at >= 0 ? <span className={styles.frame} data-col={at % 7} data-row={Math.floor(at / 7)} aria-hidden="true" /> : null}
        {[0, 1, 2, 3, 4, 5].map((week) => (
          <div key={week} role="row" className={styles.week}>
            {dates.slice(week * 7, week * 7 + 7).map((date) => {
              const items = days.get(date) ?? NOTHING;
              const outside = date.slice(0, 7) !== month.slice(0, 7);
              return (
                <div
                  key={date}
                  role="gridcell"
                  tabIndex={date === stop ? 0 : -1}
                  className={styles.day}
                  data-day={date}
                  data-outside={outside ? "" : undefined}
                  aria-current={date === today ? "date" : undefined}
                  aria-selected={date === selected}
                  aria-label={`${longDate(date)}${countWords(items.length)}`}
                  onClick={() => onSelect(date)}
                >
                  <span className={styles.top}>
                    <span className={styles.number}>{Number(date.slice(8))}</span>
                    {SHOWN.map((shown) =>
                      items.length > shown ? (
                        <span key={shown} className={styles.beyond} data-shown={shown}>
                          {items.length - shown} more
                        </span>
                      ) : null,
                    )}
                  </span>
                  {items.length > 0 ? (
                    <>
                      <span className={styles.count} data-pile={Math.min(items.length, 3)}>
                        {items.length}
                      </span>
                      <span className={styles.items}>
                        {items.slice(0, 4).map((item) => (
                          <ItemChip key={item.id} item={item} look="line" />
                        ))}
                      </span>
                    </>
                  ) : null}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
});
