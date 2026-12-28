"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

/** Keyboard shortcuts, with the rules of docs/ux/NAVIGATION.md section 7. Used by the shell and by the calendar. */

const STORE = "single-key-shortcuts";
const listeners = new Set<() => void>();
/** For a browser that refuses `localStorage`: the choice then lasts until the page is closed. */
let fallback = true;

function singleKeysOn(): boolean {
  try {
    return localStorage.getItem(STORE) !== "off";
  } catch {
    return fallback;
  }
}

/** The switch in the shortcuts panel. It is kept on this device only. WCAG 2.1.4 asks for it. */
export function setSingleKeys(on: boolean): void {
  fallback = on;
  try {
    if (on) localStorage.removeItem(STORE);
    else localStorage.setItem(STORE, "off");
  } catch {
    // Kept in `fallback`.
  }
  for (const listener of listeners) listener();
}

export function useSingleKeysOn(): boolean {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      addEventListener("storage", notify);
      return () => {
        listeners.delete(notify);
        removeEventListener("storage", notify);
      };
    },
    singleKeysOn,
    () => true,
  );
}

/** A dialog, sheet or menu is in front of the page. */
export const somethingIsOpen = (): boolean =>
  document.querySelector("dialog[open], [popover]:is([role=dialog], [role=menu])[data-state='open']") !== null;

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || target.matches("input:not([type=radio], [type=checkbox]), textarea, select"));

/** What a key opens appears at once (styles/shell). The first press of a pointer brings the movement back. */
export function markKeyboard(): void {
  document.documentElement.toggleAttribute("data-by-key", true);
  addEventListener("pointerdown", () => document.documentElement.removeAttribute("data-by-key"), { once: true, capture: true });
}

/**
 * Single keys for one page: `useSingleKeys({ t: goToToday, m: showMonth })`. Lower case. They do nothing while the
 * student is typing, holds Ctrl, Alt or Cmd, has a panel open, or has turned them off.
 */
export function useSingleKeys(keys: Record<string, () => void>): void {
  const latest = useRef(keys);
  useEffect(() => {
    latest.current = keys;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
      const run = latest.current[event.key.toLowerCase()];
      if (!run || isTyping(event.target) || !singleKeysOn() || somethingIsOpen()) return;
      event.preventDefault();
      markKeyboard();
      run();
    };
    addEventListener("keydown", onKeyDown);
    return () => removeEventListener("keydown", onKeyDown);
  }, []);
}

const noChange = () => () => {};
/** "Cmd" on a Mac, "Ctrl" elsewhere and on the server. */
export const useCommandKey = (): "Cmd" | "Ctrl" =>
  useSyncExternalStore(
    noChange,
    () => (/Mac|iPhone|iPad/.test(navigator.userAgent) ? "Cmd" : "Ctrl"),
    () => "Ctrl",
  );
