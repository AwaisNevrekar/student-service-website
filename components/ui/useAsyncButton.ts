"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ButtonState } from "./Button";

const MIN_LOADING = 400;
const SHOW_SUCCESS = 1400;

/**
 * Runs an action behind a `Button`: loading at once, a tick when it worked, back to idle after.
 * `action` returns false (or throws) when it failed; show the reason in the form. A second press
 * while it runs does nothing. The promise from `run` settles as soon as the action does.
 */
export function useAsyncButton() {
  const [state, setState] = useState<ButtonState>("idle");
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const run = useCallback(async (action: () => Promise<boolean | void>): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true;
    clearTimeout(timer.current);
    setState("loading");
    const started = performance.now();
    let worked = false;
    try {
      worked = (await action()) !== false;
      return worked;
    } finally {
      busy.current = false;
      // A spinner that has appeared stays long enough to be seen; a quick answer never shows one.
      const passed = performance.now() - started;
      const wait = passed > 180 && passed < MIN_LOADING ? MIN_LOADING - passed : 0;
      timer.current = setTimeout(() => {
        setState(worked ? "success" : "idle");
        if (worked) timer.current = setTimeout(() => setState("idle"), SHOW_SUCCESS);
      }, wait);
    }
  }, []);

  return { state, run };
}
