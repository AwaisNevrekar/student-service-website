"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { resetPasswordInput } from "@/lib/schemas/auth";

/** Takes the token out of the address bar. Null when the link has none, or was cut short. */
function takeToken(): string | null {
  const found = new URLSearchParams(location.hash.slice(1)).get("token");
  if (location.hash) history.replaceState(null, "", location.pathname);
  return resetPasswordInput.shape.token.safeParse(found).success ? found : null;
}

/**
 * The token of an email link (`#token=...`). It lives in this component's memory and nowhere else. `undefined` until
 * the page has started, `null` when the link cannot work.
 */
export function useLinkToken(): [token: string | null | undefined, drop: () => void] {
  const [token, setToken] = useState<string | null | undefined>(undefined);

  // Before the first paint. React may run this twice in development; the second time finds nothing to add.
  useLayoutEffect(() => {
    const found = takeToken();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the fragment exists only in the browser, and is read once
    setToken((known) => found ?? known ?? null);
  }, []);

  useEffect(() => {
    // The router remembers the first address, token included, and starts to listen after this component.
    const router = setTimeout(() => history.replaceState(null, "", location.pathname), 0);
    // A newer link, opened in the same tab, changes only the fragment.
    const onHash = () => {
      if (location.hash) setToken(takeToken());
    };
    addEventListener("hashchange", onHash);
    return () => {
      clearTimeout(router);
      removeEventListener("hashchange", onHash);
    };
  }, []);

  return [token, () => setToken(null)];
}
