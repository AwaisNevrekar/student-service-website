"use client";

import { Plus } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { openAdd } from "@/components/shell/addKind";
import { DateStamp, type DateStampHandle } from "@/components/stamp/DateStamp";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { Skeleton } from "@/components/ui/States";
import { formatDate } from "@/lib/logic";
import styles from "./day.module.css";
import { ItemRow } from "./ItemRow";
import type { Item } from "./items";

export type DayCardProps = {
  date: string;
  today: string;
  /** "Today", "in 3 days". */
  when: string;
  /** Null while they are on their way. */
  items: readonly Item[] | null;
  /** Instead of "Nothing on ...", for a filter or a calendar without anything in it. */
  empty?: ReactNode;
  /** The agenda is a list already, so there the card has only its head. */
  headOnly: boolean;
  stamp: Ref<DateStampHandle>;
};

/**
 * The card of the chosen day. On a wide screen the date stamp stands on it, runs off the top of the page, and rolls
 * to every day that is chosen.
 */
export function DayCard({ date, today, when, items, empty, headOnly, stamp }: DayCardProps) {
  const day = formatDate(date, today);
  return (
    <aside className={styles.place} aria-labelledby="calendar-day">
      <div className={styles.stand}>
        <DateStamp ref={stamp} date={date} size="m" interactive rollIn className={styles.stamp} />
      </div>
      <div className={cx(styles.card, "mat-card raise-m")} data-head-only={headOnly ? "" : undefined}>
        <div className={styles.head}>
          <h2 id="calendar-day" tabIndex={-1} className="text-xl">
            {day}
          </h2>
          <p className={styles.when}>{when}</p>
        </div>
        {headOnly ? null : items === null ? (
          <div className={styles.bones} aria-hidden="true">
            {[0, 1].map((row) => (
              <div key={row} className={styles.bone}>
                <Skeleton className="w-10" />
                <div>
                  <Skeleton className="w-3/4" />
                  <Skeleton className="w-1/2 text-s" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length > 0 ? (
          // The key makes the rows of another day step in again.
          <ul key={date} className={styles.rows}>
            {items.map((item) => (
              <ItemRow key={item.id} item={item} />
            ))}
          </ul>
        ) : (
          (empty ?? <p className={styles.nothing}>Nothing on {day}.</p>)
        )}
        <div className={styles.foot}>
          <Button variant="accent" block iconStart={<Plus />} onClick={openAdd} className="px-3">
            Add on {day}
          </Button>
        </div>
      </div>
    </aside>
  );
}
