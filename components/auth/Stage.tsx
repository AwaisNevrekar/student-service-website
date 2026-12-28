"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { FocusOnArrival } from "@/components/shell/FocusOnArrival";
import { DateStamp, type DateStampHandle } from "@/components/stamp/DateStamp";
import { StampMark } from "@/components/stamp/StampMark";
import { formatDate, localDate } from "@/lib/logic";
import styles from "./auth.module.css";

interface Strike {
  /** The one word it prints. Without it only the date is printed. */
  word?: string;
  /** Counts strikes. */
  n: number;
  /** The page it belongs to. It is gone on the next one. */
  page: string;
}
interface Stamp {
  /** Pulls back, strikes and prints. Settles when the mark can be seen. */
  strike: (word?: string) => Promise<void>;
  mark: Strike | null;
  /** "28 Dec 2026" */
  today: string;
}

const StampContext = createContext<Stamp | null>(null);

function useStage(): Stamp {
  const stamp = useContext(StampContext);
  if (!stamp) throw new Error("The stamp needs the (auth) layout around it");
  return stamp;
}

/** The moment of success. `await strike("Done")`, then go on. */
export const useStrike = (): Stamp["strike"] => useStage().strike;

const never = () => () => {};
const browserDate = () => localDate(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone);

/** How long the mark stays in view before the next page takes over. */
const SEEN = 620;

/**
 * The frame of every page before sign in: a cloth-bound cover with the date stamp standing on it, and the page's own
 * card beside or below. The stamp stays while the pages change.
 */
export function Stage({ serverDate, children }: { serverDate: string; children: ReactNode }) {
  const page = usePathname();
  const date = useSyncExternalStore(never, browserDate, () => serverDate);
  const stamp = useRef<DateStampHandle>(null);
  const landed = useRef<() => void>(undefined);
  const next = useRef<Strike>(undefined);
  const [mark, setMark] = useState<Strike | null>(null);

  const value = useMemo<Stamp>(
    () => ({
      today: formatDate(date).slice(4),
      mark: mark?.page === page ? mark : null,
      strike: (word) =>
        new Promise((resolve) => {
          next.current = { word, page, n: (next.current?.n ?? 0) + 1 };
          landed.current = () => setTimeout(resolve, SEEN);
          stamp.current?.strike();
        }),
    }),
    [date, mark, page],
  );

  return (
    <StampContext value={value}>
      <div className={styles.frame}>
        <div className={`${styles.cloth} mat-cloth raise-l`} data-theme="dark" aria-hidden="true" />
        <div className={styles.stage} aria-hidden="true">
          <div className={`${styles.slip} mat-card raise-m`}>
            <Mark size="l" />
          </div>
          <div className={styles.stamp} data-theme="dark">
            <DateStamp
              ref={stamp}
              date={date}
              size="hero"
              interactive
              rollIn
              onStrike={() => {
                if (next.current) setMark(next.current);
                landed.current?.();
              }}
            />
          </div>
        </div>
        {children}
        <FocusOnArrival />
      </div>
    </StampContext>
  );
}

function Mark({ size }: { size: "m" | "l" }) {
  const { mark, today } = useStage();
  if (!mark) return null;
  return mark.word ? (
    <StampMark key={mark.n} size={size} note={today}>
      {mark.word}
    </StampMark>
  ) : (
    <StampMark key={mark.n} size={size}>
      {today}
    </StampMark>
  );
}

/**
 * Where the stamp prints on phones: on the card itself. Wide screens have the slip under the stamp. It goes last on
 * the page, so that nothing moves when it lands.
 */
export function CardMark() {
  return (
    <div className={styles.cardMark} aria-hidden="true">
      <Mark size="m" />
    </div>
  );
}
