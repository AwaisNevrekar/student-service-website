"use client";

import { useEffect, useRef, type HTMLAttributes } from "react";
import { createLoop, ease } from "./loop";
import { isPointerFine, prefersReducedMotion } from "./media";

export type TiltProps = Omit<HTMLAttributes<HTMLDivElement>, "style"> & {
  /** Largest lean in degrees. Default 4.5, which is also the most the design allows. */
  max?: number;
};

/**
 * Leans toward the mouse. Anything inside with `data-tilt-drift` drifts the other way.
 * Mouse only; still on touch and with reduced motion.
 */
export function Tilt({ max = 4.5, children, ...rest }: TiltProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const now = { x: 0, y: 0 };
    const goal = { x: 0, y: 0 };
    const loop = createLoop((seconds) => {
      now.x = ease(now.x, goal.x, seconds);
      now.y = ease(now.y, goal.y, seconds);
      const done = Math.abs(goal.x - now.x) + Math.abs(goal.y - now.y) < 0.002;
      if (done) Object.assign(now, goal);
      el.style.setProperty("--tilt-x", `${(-now.y * max).toFixed(3)}deg`);
      el.style.setProperty("--tilt-y", `${(now.x * max).toFixed(3)}deg`);
      el.style.setProperty("--drift-x", `${(-now.x * 7).toFixed(2)}px`);
      el.style.setProperty("--drift-y", `${(-now.y * 7).toFixed(2)}px`);
      return !done;
    });
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !isPointerFine() || prefersReducedMotion()) return;
      const box = el.getBoundingClientRect();
      goal.x = Math.max(-1, Math.min(1, ((event.clientX - box.left) / box.width) * 2 - 1));
      goal.y = Math.max(-1, Math.min(1, ((event.clientY - box.top) / box.height) * 2 - 1));
      loop.start();
    };
    const leave = () => {
      goal.x = 0;
      goal.y = 0;
      loop.start();
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      loop.stop();
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [max]);

  return (
    <div {...rest} ref={ref} data-tilt="">
      {children}
    </div>
  );
}
