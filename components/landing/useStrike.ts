"use client";

import { useCallback, useEffect, useRef } from "react";
import type { DateStampHandle } from "@/components/stamp/DateStamp";
import { prefersReducedMotion } from "@/components/motion/media";

/** Where the printing die sits in the stamp's drawing, as shares of its box. */
const DIE = { left: 0.107, bottom: 0.995 };
const DURATION = 1360;
/** The stamp lifts while it travels, and lands 385 ms after this. */
const LIFT_AFTER = 130;

/**
 * Carries the giant stamp to a spot on a card and back. It pulls away first, sweeps over, strikes and returns, which
 * uncovers the print. A second call half way starts from where the stamp is. With reduced motion only the print appears.
 */
export function useStrike() {
  /** Around the `DateStamp`. Nothing else may move it. */
  const mover = useRef<HTMLDivElement>(null);
  const stamp = useRef<DateStampHandle>(null);
  /** The empty box the date is printed in. */
  const spot = useRef<HTMLDivElement>(null);
  const lift = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(lift.current), []);

  const strike = useCallback(() => {
    const el = mover.current;
    const body = el?.firstElementChild;
    const place = spot.current;
    if (!el || !body || !place) return;
    if (prefersReducedMotion()) {
      stamp.current?.strike();
      return;
    }
    clearTimeout(lift.current);
    const from = getComputedStyle(el).transform;
    for (const animation of el.getAnimations()) animation.cancel();
    const at = body.getBoundingClientRect();
    const to = place.getBoundingClientRect();
    const x = to.left - (at.left + at.width * DIE.left) - at.width * 0.02;
    const y = to.bottom - (at.top + at.height * DIE.bottom);
    const there = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    el.dataset.striking = "";
    const travel = el.animate(
      [
        { transform: from === "none" ? "translate3d(0, 0, 0)" : from, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
        { offset: 0.1, transform: `translate3d(${(-x * 0.08).toFixed(1)}px, ${(-Math.abs(y) * 0.05).toFixed(1)}px, 0)`, easing: "cubic-bezier(0.6, 0, 0.2, 1)" },
        { offset: 0.35, transform: there, easing: "linear" },
        { offset: 0.5, transform: there, easing: "cubic-bezier(0.45, 0, 0.15, 1)" },
        { transform: "translate3d(0, 0, 0)" },
      ],
      { duration: DURATION },
    );
    travel.onfinish = () => {
      delete el.dataset.striking;
    };
    lift.current = setTimeout(() => stamp.current?.strike(), LIFT_AFTER);
  }, []);

  return { mover, stamp, spot, strike };
}

/** The table gives a little under the blow. */
export function thump(el: HTMLElement | null) {
  if (!el || prefersReducedMotion()) return;
  el.animate([{ transform: "none" }, { offset: 0.25, transform: "translateY(5px)" }, { transform: "none" }], {
    duration: 260,
    easing: "cubic-bezier(0.23, 1, 0.32, 1)",
  });
}
