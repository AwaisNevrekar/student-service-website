"use client";

import { useRef, type MouseEvent, type ReactNode } from "react";
import { prefersReducedMotion } from "../motion/media";
import { cx } from "./cx";
import styles from "./Disclosure.module.css";

export type DisclosureProps = {
  /** The question or heading. */
  summary: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  className?: string;
};

const GENTLE = "cubic-bezier(0.45, 0, 0.15, 1)";

/**
 * One row that opens. A real `<details>`, so it works without scripts and with find-in-page.
 * It opens and closes the same way every time, and a press half way turns it round.
 */
export function Disclosure({ summary, children, defaultOpen = false, className }: DisclosureProps) {
  const root = useRef<HTMLDetailsElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const running = useRef<Animation[]>([]);

  const onClick = (event: MouseEvent) => {
    const el = root.current;
    const inner = content.current;
    if (!el || !inner) return;
    const opening = el.dataset.open === undefined ? !el.open : el.dataset.open !== "true";
    el.dataset.open = String(opening);
    if (prefersReducedMotion()) return; // the browser's own instant toggle

    event.preventDefault();
    const from = el.offsetHeight;
    const shown = el.open ? Number(getComputedStyle(inner).opacity) : 0;
    for (const animation of running.current) animation.cancel();
    el.open = opening;
    const to = el.offsetHeight;
    el.open = true; // stays open while it moves
    const duration = opening ? 600 : 460;
    const height = el.animate({ height: [`${from}px`, `${to}px`] }, { duration, easing: GENTLE });
    const fade = inner.animate(
      { opacity: [shown, opening ? 1 : 0], transform: [`translateY(${(shown - 1) * 10}px)`, `translateY(${opening ? 0 : -10}px)`] },
      { duration: duration * 0.8, easing: GENTLE, fill: "forwards" },
    );
    const mine = [height, fade];
    running.current = mine;
    height.onfinish = () => {
      if (running.current !== mine) return; // a newer press took over
      el.open = opening;
      fade.cancel();
      running.current = [];
    };
  };

  return (
    <details ref={root} open={defaultOpen} className={cx(styles.item, className)}>
      <summary className={styles.summary} onClick={onClick}>
        {summary}
        <span className={styles.sign} aria-hidden="true" />
      </summary>
      <div ref={content} className={styles.content}>
        {children}
      </div>
    </details>
  );
}
