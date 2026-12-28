"use client";

import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/components/motion/media";
import { DateStamp } from "@/components/stamp/DateStamp";
import { StampMark } from "@/components/stamp/StampMark";
import { formatDate } from "@/lib/logic/format";
import styles from "./closing.module.css";
import { useToday } from "./today";
import { thump, useStrike } from "./useStrike";

/**
 * The last card, with today's date on it. When it has scrolled fully into view, the stamp strikes the date. It is armed
 * again once the card has left the screen. Without scripts, and with reduced motion, the date is simply there.
 */
export function ClosingCard({ serverDate }: { serverDate: string }) {
  const today = useToday(serverDate);
  const { mover, stamp, spot, strike } = useStrike();
  const card = useRef<HTMLDivElement>(null);
  const [printed, setPrinted] = useState(true);

  useEffect(() => {
    const place = spot.current;
    const whole = card.current;
    if (!place || !whole) return;
    let armed = false;
    const away = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting || prefersReducedMotion()) return;
      armed = true;
      setPrinted(false);
    });
    const here = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || !armed) return;
        armed = false;
        strike();
      },
      { threshold: 0.98 },
    );
    away.observe(whole);
    here.observe(place);
    return () => {
      away.disconnect();
      here.disconnect();
    };
  }, [spot, strike]);

  return (
    <div className={styles.scene}>
      <div data-theme="light">
        <div ref={card} className={`${styles.card} mat-card raise-l`}>
          <div className={styles.heads}>
            <span>Date due</span>
            <span>What</span>
            <span>Course</span>
          </div>
          <div className={styles.line}>
            <div ref={spot} className={styles.spot}>
              {printed ? <StampMark animate={false}>{formatDate(today).slice(4)}</StampMark> : null}
            </div>
          </div>
          <div className={styles.line} />
          <div className={styles.line} />
        </div>
      </div>
      <div className={styles.stamp}>
        <div ref={mover} className={styles.mover}>
          <DateStamp
            ref={stamp}
            date={today}
            size="hero"
            interactive
            onStrike={() => {
              thump(card.current);
              setPrinted(true);
            }}
          />
        </div>
      </div>
    </div>
  );
}
