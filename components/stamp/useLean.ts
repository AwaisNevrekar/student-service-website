"use client";

import { useEffect, type RefObject } from "react";
import { createLoop, ease } from "../motion/loop";
import { isPointerFine, prefersReducedMotion } from "../motion/media";

/**
 * Leans an element toward the mouse, wherever the mouse is on the page, by writing `--lean-r`,
 * `--lean-x` and `--lean-y`. Only while the element is on screen; mouse only.
 */
export function useLean(ref: RefObject<HTMLElement | null>, enabled: boolean, degrees = 4, pixels = 14) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const now = { x: 0, y: 0 };
    const goal = { x: 0, y: 0 };
    let visible = false;
    const loop = createLoop((seconds) => {
      now.x = ease(now.x, goal.x, seconds, 5);
      now.y = ease(now.y, goal.y, seconds, 5);
      const done = Math.abs(goal.x - now.x) + Math.abs(goal.y - now.y) < 0.002;
      el.style.setProperty("--lean-r", `${(now.x * degrees).toFixed(3)}deg`);
      el.style.setProperty("--lean-x", `${(now.x * pixels).toFixed(2)}px`);
      el.style.setProperty("--lean-y", `${(now.y * pixels).toFixed(2)}px`);
      return !done;
    });
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !visible || !isPointerFine() || prefersReducedMotion()) return;
      const box = el.getBoundingClientRect();
      const reach = Math.max(window.innerWidth, 1) * 0.6;
      goal.x = Math.max(-1, Math.min(1, (event.clientX - (box.left + box.width / 2)) / reach));
      goal.y = Math.max(-1, Math.min(1, (event.clientY - (box.top + box.height / 2)) / reach));
      loop.start();
    };
    const rest = () => {
      goal.x = 0;
      goal.y = 0;
      loop.start();
    };
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      if (!visible) loop.stop();
    });
    seen.observe(el);
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", rest);
    return () => {
      loop.stop();
      seen.disconnect();
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", rest);
    };
  }, [degrees, enabled, pixels, ref]);
}
