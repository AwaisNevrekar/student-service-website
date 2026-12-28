"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { thump } from "@/components/landing/useStrike";
import { prefersReducedMotion } from "@/components/motion/media";
import { DateStamp, type DateStampHandle } from "@/components/stamp/DateStamp";
import { useAccount } from "@/lib/client/account";
import { formatDate, localDayBounds } from "@/lib/logic";
import styles from "./today.module.css";
import { whenNoPanel } from "./useQuickSave";

const STORE = "today-stamped";
const STALE_MS = 5 * 60_000;

/** Stamps the day once: true for the first time this date is seen on this device. */
function firstTime(date: string): boolean {
  try {
    return localStorage.getItem(STORE) !== date;
  } catch {
    return false;
  }
}
function remember(date: string): void {
  try {
    localStorage.setItem(STORE, date);
  } catch {
    // Then it stamps again next time.
  }
}

/**
 * The date, as the stamp itself. It rolls to the day and strikes the card the first time the day is opened; after
 * that it only stands there, and leans and turns for whoever plays with it. A page that stays open is read again
 * at midnight of the account's time zone, and when the student comes back to it after a while.
 */
export function DayStamp({ date }: { date: string }) {
  const { timezone } = useAccount();
  const router = useRouter();
  const stamp = useRef<DateStampHandle>(null);
  const [rolls, setRolls] = useState(false);

  useEffect(() => {
    if (!firstTime(date)) return;
    if (prefersReducedMotion()) {
      remember(date);
      return;
    }
    const roll = setTimeout(() => setRolls(true), 250);
    const strike = setTimeout(() => {
      remember(date);
      stamp.current?.strike();
    }, 1500);
    return () => {
      clearTimeout(roll);
      clearTimeout(strike);
    };
  }, [date]);

  useEffect(() => {
    let read = performance.now();
    const refresh = () => {
      read = performance.now();
      whenNoPanel(() => router.refresh());
    };
    // The server says what day it is. A wrong clock here only asks once too often.
    const left = localDayBounds(date, timezone).end.getTime() - Date.now();
    const midnight = left > 0 ? setTimeout(refresh, left + 1000) : undefined;
    const back = () => {
      if (document.visibilityState === "visible" && performance.now() - read > STALE_MS) refresh();
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      clearTimeout(midnight);
      document.removeEventListener("visibilitychange", back);
    };
  }, [date, router, timezone]);

  return (
    <DateStamp
      ref={stamp}
      date={date}
      interactive
      rollIn={rolls}
      onStrike={() => thump(document.querySelector<HTMLElement>("[data-day-card]"))}
      label={formatDate(date)}
      className={styles.stamp}
    />
  );
}
