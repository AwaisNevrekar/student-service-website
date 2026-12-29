import { useEffect } from "react";

/** Browser only. Keeps the tabs of one browser with the same student, which matters on a shared computer. */

let channel: BroadcastChannel | null = null;
/** One for the whole tab: a tab never hears its own message on it. */
const open = (): BroadcastChannel | null => {
  if (!channel && typeof BroadcastChannel !== "undefined") channel = new BroadcastChannel("session");
  return channel;
};

/** Tells the other tabs that someone signed in or out here. */
export function tellOtherTabs(): void {
  open()?.postMessage("changed");
}

/**
 * For every page that shows something of a student. When another tab signs in or out, this one starts again: a full
 * page load, so nothing of the student before stays on screen or in memory. `/login` sends a student who is still
 * signed in straight on.
 */
export function useSameStudent(): void {
  useEffect(() => {
    const tabs = open();
    const leave = () => location.replace("/login");
    tabs?.addEventListener("message", leave);
    return () => tabs?.removeEventListener("message", leave);
  }, []);
}
