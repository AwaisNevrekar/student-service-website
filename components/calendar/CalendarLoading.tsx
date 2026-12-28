"use client";

import { useState } from "react";
import { Loading, Skeleton } from "@/components/ui/States";
import { cx } from "@/components/ui/cx";
import { useAccount } from "@/lib/client/account";
import { useAddress } from "@/lib/client/address";
import { localDate } from "@/lib/logic";
import styles from "./calendar.module.css";
import { DayCard } from "./DayCard";
import { Header } from "./Header";
import type { Days } from "./items";
import { MonthSheet } from "./MonthSheet";
import { daysOf, isDay, isView, spanOf } from "./range";
import { WeekSheet } from "./WeekSheet";

const NO_DAYS: Days = new Map();
const nothing = () => {};

/** The page before its items: the real month with its real days, on the same places, so nothing moves afterwards. */
export function CalendarLoading() {
  const { timezone, weekStart } = useAccount();
  const params = useAddress();
  const [today] = useState(() => localDate(new Date(), timezone));
  const wantedView = params.get("view");
  const view = isView(wantedView) ? wantedView : "month";
  const wantedDate = params.get("date");
  const date = isDay(wantedDate) ? wantedDate : today;
  const dates = daysOf(spanOf(view, date, weekStart));
  const shared = { dates, days: NO_DAYS, today, selected: date, onSelect: nothing, onKeyDown: nothing };
  return (
    <Loading label="Loading your calendar" className={styles.page}>
      <div className={styles.layout} inert>
        <Header view={view} date={date} courses={[]} filter={{ course: null, type: null }} onView={nothing} onStep={nothing} onToday={nothing} />
        <div className={styles.board}>
          {view === "month" ? (
            <MonthSheet {...shared} month={date.slice(0, 7)} stop={date} />
          ) : view === "week" ? (
            <WeekSheet {...shared} />
          ) : (
            <div className={cx(styles.failure, "mat-card raise-m")}>
              <div className="grid w-full gap-6 self-start p-6">
                {[0, 1, 2, 3].map((line) => (
                  <Skeleton key={line} shape="block" className="h-14 w-full" />
                ))}
              </div>
            </div>
          )}
        </div>
        <DayCard date={date} today={today} when="" items={null} headOnly={view === "agenda"} stamp={null} />
      </div>
    </Loading>
  );
}
