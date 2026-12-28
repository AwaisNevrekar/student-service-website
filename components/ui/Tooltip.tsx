"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./overlay.module.css";
import { placeBeside, setPresence } from "./presence";

export type TooltipProps = {
  /** The same words as the button's `label`, or its shortcut. Never the only place a fact appears. */
  text: string;
  side?: "top" | "bottom";
  /** One focusable element. */
  children: ReactNode;
};

/** When a tip closed a moment ago, the next one in the row opens without the wait. */
let lastClosed = 0;

/** Shows the name of an icon button on hover and keyboard focus. Not on touch. */
export function Tooltip({ text, side = "top", children }: TooltipProps) {
  const anchor = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const box = anchor.current;
    const el = tip.current;
    if (!box || !el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = () =>
      setPresence(
        el,
        true,
        () => {
          el.showPopover();
          placeBeside(el, box, { side, gap: 6 });
        },
        () => el.hidePopover(),
      );
    const hide = () => {
      clearTimeout(timer);
      if (el.dataset.state === "open") lastClosed = performance.now();
      setPresence(el, false, () => undefined, () => el.hidePopover());
    };
    const enter = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      timer = setTimeout(show, performance.now() - lastClosed < 400 ? 0 : 420);
    };
    const focus = (event: FocusEvent) => {
      if ((event.target as Element).matches(":focus-visible")) show();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    box.addEventListener("pointerenter", enter);
    box.addEventListener("pointerleave", hide);
    box.addEventListener("pointerdown", hide);
    box.addEventListener("focusin", focus);
    box.addEventListener("focusout", hide);
    document.addEventListener("keydown", key);
    return () => {
      clearTimeout(timer);
      box.removeEventListener("pointerenter", enter);
      box.removeEventListener("pointerleave", hide);
      box.removeEventListener("pointerdown", hide);
      box.removeEventListener("focusin", focus);
      box.removeEventListener("focusout", hide);
      document.removeEventListener("keydown", key);
    };
  }, [side]);

  return (
    <span ref={anchor} className={styles.anchor}>
      {children}
      <span ref={tip} popover="manual" className={styles.tip} aria-hidden="true">
        {text}
      </span>
    </span>
  );
}
