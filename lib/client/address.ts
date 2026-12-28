"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useSyncExternalStore } from "react";

/** In TypeScript's own list only from a newer `lib`; in the browsers it is there or it is not. */
const navigationOf = () => (window as { navigation?: EventTarget }).navigation;

function subscribe(changed: () => void) {
  const navigation = navigationOf();
  // Next.js writes the address in the middle of a React commit, where no update may start. So: right after it.
  const notify = () => queueMicrotask(changed);
  navigation?.addEventListener("currententrychange", notify);
  addEventListener("popstate", notify);
  return () => {
    navigation?.removeEventListener("currententrychange", notify);
    removeEventListener("popstate", notify);
  };
}

/**
 * What the address bar says now, for panels, tabs and filters that live there. `useSearchParams()` says the same,
 * but its change waits while a `router.refresh()` or a page change is still loading, so a press on a slow
 * connection would do nothing for a while. This one answers at once.
 */
export function useAddress(): URLSearchParams {
  // Also the way to hear of a change in a browser without the Navigation API.
  const fromNext = useSearchParams().toString();
  const search = useSyncExternalStore(
    subscribe,
    () => location.search,
    () => fromNext,
  );
  return useMemo(() => new URLSearchParams(search), [search]);
}
