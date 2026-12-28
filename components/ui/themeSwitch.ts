"use client";

import { useSyncExternalStore } from "react";
import { prefersReducedMotion } from "../motion/media";
import { THEME_COLOR, THEME_COOKIE, type Theme } from "../theme";

const YEAR = 60 * 60 * 24 * 365;
const DARK = "(prefers-color-scheme: dark)";
const listeners = new Set<() => void>();

function system(): Theme {
  return window.matchMedia(DARK).matches ? "dark" : "light";
}

function current(): Theme {
  const chosen = document.documentElement.dataset.theme;
  return chosen === "dark" || chosen === "light" ? chosen : system();
}

function apply(theme: Theme) {
  const root = document.documentElement;
  // Choosing what the device already shows goes back to following the device.
  const follow = theme === system();
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${THEME_COOKIE}=${follow ? "" : theme}; Path=/; Max-Age=${follow ? 0 : YEAR}; SameSite=Lax${secure}`;
  if (follow) delete root.dataset.theme;
  else root.dataset.theme = theme;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) meta.content = THEME_COLOR[theme];
  for (const listener of listeners) listener();
}

type Reveal = { from: Theme; back: boolean; animation?: Animation };
let reveal: Reveal | undefined;

/**
 * Turns the other theme on. It spreads in a circle from `origin`, usually the switch itself; a
 * second call half way takes it back. Without support, or with reduced motion, it changes at once.
 */
export function switchTheme(origin?: Element | null) {
  if (reveal) {
    // The browser changes the page a moment after the first call, so `current()` may still be old.
    reveal.back = !reveal.back;
    reveal.animation?.reverse();
    return;
  }
  const from = current();
  const to: Theme = from === "dark" ? "light" : "dark";
  if (!("startViewTransition" in document) || prefersReducedMotion()) {
    apply(to);
    return;
  }
  const box = origin?.getBoundingClientRect();
  const target = origin?.closest("button")?.getBoundingClientRect() ?? box;
  const x = box ? box.left + box.width / 2 : innerWidth / 2;
  const y = box ? box.top + box.height / 2 : 0;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const mine: Reveal = { from, back: false };
  reveal = mine;
  const transition = document.startViewTransition(() => apply(to));
  // During the reveal the browser sends every press to <html>, never to the switch underneath.
  const again = (event: MouseEvent) => {
    if (!target || event.target !== document.documentElement) return;
    const inside = event.clientX >= target.left && event.clientX <= target.right && event.clientY >= target.top && event.clientY <= target.bottom;
    if (inside) switchTheme();
  };
  document.addEventListener("click", again);
  const finish = () => {
    document.removeEventListener("click", again);
    reveal = undefined;
    if (mine.back) apply(mine.from);
    transition.skipTransition();
  };
  transition.ready.then(
    () => {
      if (mine.back) {
        finish();
        return;
      }
      mine.animation = document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 700, easing: "cubic-bezier(0.77, 0, 0.175, 1)", pseudoElement: "::view-transition-new(root)", fill: "both" },
      );
      mine.animation.onfinish = finish;
    },
    // The browser skipped the reveal, for example in a hidden tab. The theme itself still changes.
    () => transition.updateCallbackDone.then(finish, finish),
  );
}

/** Whether the dark theme shows. False on the server and while the page starts up. */
export function useIsDark(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(DARK);
      listeners.add(notify);
      list.addEventListener("change", notify);
      return () => {
        listeners.delete(notify);
        list.removeEventListener("change", notify);
      };
    },
    () => current() === "dark",
    () => false,
  );
}
