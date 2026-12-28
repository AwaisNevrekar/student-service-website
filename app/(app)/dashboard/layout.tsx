import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DayStamp } from "@/components/today/DayStamp";
import styles from "@/components/today/today.module.css";
import { requireUser } from "@/lib/auth/require-user";
import { localDate, weekdayOf } from "@/lib/logic";

export const metadata: Metadata = { title: "Today" };

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The heading and the stamp stand here, not in the page, so they are the same ones before and after it has loaded. */
export default async function TodayLayout({ children }: { children: ReactNode }) {
  const { timezone } = await requireUser();
  const date = localDate(new Date(), timezone);
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1 tabIndex={-1} className="enter-settle">
            Today
          </h1>
          <p className={styles.weekday}>{WEEKDAYS[weekdayOf(date)]}</p>
        </div>
        <DayStamp date={date} />
      </header>
      {children}
    </div>
  );
}
