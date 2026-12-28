"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** How long a slow page may take to bring its heading. */
const PATIENCE_MS = 15_000;

/**
 * After a page change the focus goes to the page's `h1`, so a keyboard or a screen reader starts there and not
 * at the old link (docs/ux/NAVIGATION.md section 8). Next announces the new title by itself.
 */
export function FocusOnArrival() {
  const pathname = usePathname();
  const last = useRef(pathname);

  useEffect(() => {
    if (last.current === pathname) return; // the first page: the browser starts at the top
    last.current = pathname;
    const main = document.getElementById("main");
    if (!main) return;

    const settle = () => {
      const target = main.querySelector<HTMLElement>("h1") ?? main;
      const at = document.activeElement;
      if (at === target) return;
      // A field of the new page that took the focus keeps it, and so does an open panel or menu.
      if (at !== main && (main.contains(at) || at?.closest("dialog, [popover]"))) return;
      if (target !== main) target.tabIndex = -1;
      target.focus({ preventScroll: true });
    };
    const watch = new MutationObserver(settle);
    const stop = () => {
      clearTimeout(timer);
      watch.disconnect();
      document.removeEventListener("focusin", settle);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", stop);
    };
    // From the first Tab or press on, the student decides where the focus is.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Tab") stop();
    };
    const timer = setTimeout(stop, PATIENCE_MS);
    settle();
    // A skeleton comes first, and its heading is replaced when the page is ready.
    watch.observe(main, { childList: true, subtree: true });
    // A menu or panel that led here gives the focus back to its button once it has closed.
    document.addEventListener("focusin", settle);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", stop);
    return stop;
  }, [pathname]);

  return null;
}
