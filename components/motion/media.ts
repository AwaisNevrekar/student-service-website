"use client";

import { useSyncExternalStore } from "react";

const REDUCED = "(prefers-reduced-motion: reduce)";
const FINE = "(hover: hover) and (pointer: fine)";

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** True when the reader asked for less motion. False on the server. */
export function useReducedMotion(): boolean {
  return useMedia(REDUCED);
}

/** True with a mouse or trackpad. False on touch and on the server. */
export function usePointerFine(): boolean {
  return useMedia(FINE);
}

/** The same two checks for event handlers and effects. Browser only. */
export function prefersReducedMotion(): boolean {
  return window.matchMedia(REDUCED).matches;
}
export function isPointerFine(): boolean {
  return window.matchMedia(FINE).matches;
}
