"use client";

import { useSyncExternalStore } from "react";
import { DateCell } from "@/components/ui/RuledRow";
import { formatDate } from "@/lib/logic/format";
import { addDays, localDate } from "@/lib/logic/time";

const watch = (notify: () => void) => {
  document.addEventListener("visibilitychange", notify); // a tab left open past midnight
  return () => document.removeEventListener("visibilitychange", notify);
};
const browserDate = () => localDate(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone);

/**
 * Today, `YYYY-MM-DD`. The browser starts with the date in the HTML, so both always agree, also when the HTML was
 * cached. Right after that it moves on to the visitor's own date.
 */
export function useToday(serverDate: string): string {
  return useSyncExternalStore(watch, browserDate, () => serverDate);
}

/** An example date that counts from today: a date column cell, or words such as "Tue 29 Dec". */
export function ExampleDate({ serverDate, days, look }: { serverDate: string; days: number; look: "cell" | "words" }) {
  const today = useToday(serverDate);
  const date = addDays(today, days);
  return look === "cell" ? <DateCell date={date} /> : <time dateTime={date}>{formatDate(date, today)}</time>;
}
