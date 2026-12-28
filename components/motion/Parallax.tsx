"use client";

import { useEffect, useRef, type HTMLAttributes } from "react";
import { createLoop, ease } from "./loop";
import { isPointerFine, prefersReducedMotion } from "./media";

export type ParallaxProps = Omit<HTMLAttributes<HTMLDivElement>, "style"> & {
  /** Pixels it drifts as it crosses the screen. Negative moves against the scroll. */
  scroll?: number;
  /** Pixels it drifts with the mouse. Negative moves away from it. */
  cursor?: number;
};

/** Drifts with the scroll and the mouse. Off on touch and with reduced motion. */
export function Parallax({ scroll = 40, cursor = 0, children, ...rest }: ParallaxProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const now = { x: 0, y: 0 };
    const mouse = { x: 0, y: 0 };
    let travel = 0;
    let visible = false;

    const loop = createLoop((seconds) => {
      const goalX = mouse.x * cursor;
      const goalY = mouse.y * cursor + travel * scroll;
      now.x = ease(now.x, goalX, seconds);
      now.y = ease(now.y, goalY, seconds);
      const done = Math.abs(goalX - now.x) + Math.abs(goalY - now.y) < 0.05;
      el.style.setProperty("--par-x", `${now.x.toFixed(2)}px`);
      el.style.setProperty("--par-y", `${now.y.toFixed(2)}px`);
      return !done;
    });
    const active = () => visible && isPointerFine() && !prefersReducedMotion();
    const onScroll = () => {
      if (!active()) return;
      const box = el.getBoundingClientRect();
      // 0 in the middle of the screen, 1 just below it, -1 just above it.
      const middle = box.top - now.y + box.height / 2 - window.innerHeight / 2;
      travel = Math.max(-1, Math.min(1, middle / ((window.innerHeight + box.height) / 2)));
      loop.start();
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !active()) return;
      mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
      mouse.y = (event.clientY / window.innerHeight) * 2 - 1;
      loop.start();
    };
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
    });
    seen.observe(el);
    window.addEventListener("scroll", onScroll, { passive: true });
    if (cursor !== 0) window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      loop.stop();
      seen.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onMove);
    };
  }, [cursor, scroll]);

  return (
    <div {...rest} ref={ref} data-parallax="">
      {children}
    </div>
  );
}
