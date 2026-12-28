"use client";

import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion, useReducedMotion } from "@/components/motion/media";
import { Parallax } from "@/components/motion/Parallax";
import { DateStamp } from "@/components/stamp/DateStamp";
import { StampMark } from "@/components/stamp/StampMark";
import { Button } from "@/components/ui/Button";
import { DateCell, RuledRow } from "@/components/ui/RuledRow";
import { formatDate } from "@/lib/logic/format";
import { addDays } from "@/lib/logic/time";
import { ExampleTab } from "./ExampleTab";
import styles from "./hero.module.css";
import { useToday } from "./today";
import { thump, useStrike } from "./useStrike";

const ROWS = [
  { days: 1, what: "Lab report 2", course: "PHYS 101" },
  { days: 4, what: "Reading quiz", course: "ENGL 102" },
  { days: 9, what: "Midterm exam", course: "MATH 104" },
];

/** "28 December 2026", for the announcement. */
const spoken = (date: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

/** The example card and the giant stamp that stands on it. The button makes the stamp print today's date on the last row. */
export function HeroCard({ serverDate }: { serverDate: string }) {
  const today = useToday(serverDate);
  const still = useReducedMotion();
  const { mover, stamp, spot, strike } = useStrike();
  const card = useRef<HTMLDivElement>(null);
  const [printed, setPrinted] = useState<{ n: number; date: string } | null>(null);

  // The bands roll to the date once, when the stamp is first seen. On a phone that is after a little scrolling.
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = mover.current;
    if (!el || prefersReducedMotion()) return;
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        watch.disconnect();
        setSeen(true);
      },
      { threshold: 0.3 },
    );
    watch.observe(el);
    return () => watch.disconnect();
  }, [mover]);

  return (
    <div className={styles.scene}>
      <div ref={card} className={`${styles.card} mat-card raise-l`}>
        <ExampleTab />
        <div className={styles.heads}>
          <span>Date due</span>
          <span>What</span>
          <span>Course</span>
        </div>
        <ul className={styles.rows}>
          {ROWS.map(({ days, what, course }) => (
            <RuledRow
              key={what}
              lead={<DateCell date={addDays(today, days)} />}
              title={
                <span className={styles.cells}>
                  <span>{what}</span>
                  <span className={styles.course}>{course}</span>
                </span>
              }
            />
          ))}
        </ul>
        <div className={styles.last}>
          <div ref={spot} className={styles.spot}>
            {printed ? (
              <StampMark key={printed.n} animate={still}>
                {formatDate(printed.date).slice(4)}
              </StampMark>
            ) : null}
          </div>
        </div>
        <div className={styles.press}>
          <Button size="s" onClick={strike}>
            Stamp today&apos;s date
          </Button>
          <span role="status" className="sr-only">
            {printed ? `Stamped ${spoken(printed.date)}` : ""}
          </span>
        </div>
      </div>
      <div className={styles.stamp}>
        <Parallax scroll={-36}>
          <div ref={mover} className={styles.mover}>
            <DateStamp
              ref={stamp}
              date={today}
              size="hero"
              interactive
              rollIn={seen}
              onStrike={() => {
                thump(card.current);
                setPrinted((before) => ({ n: (before?.n ?? 0) + 1, date: today }));
              }}
            />
          </div>
        </Parallax>
      </div>
    </div>
  );
}
