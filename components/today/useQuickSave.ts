"use client";

import { useRouter } from "next/navigation";
import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/Toast";
import { warmUp, type ApiFailure, type ApiResult } from "@/lib/client/api";

/** For the buttons that save with one press and no form: `MarkClass` and `DoneButton`. */

/** A second press on the same button this soon is the same press: a double click, a held Enter key. */
const SAME_PRESS_MS = 400;

export type Said = { title: string; description?: string; undo: boolean };

export type QuickSaveOptions<Value, Answer> = {
  /** What the page says is saved. */
  saved: Value;
  /** Only called when `to` differs from what the server has. One request at a time, in the order of the presses. */
  send: (to: Value) => Promise<ApiResult<Answer>>;
  /** The toast afterwards. */
  say: (to: Value, answer: Answer) => Said;
  /** The value on the button changed: at the press, and again if it had to go back. */
  onShow?: (value: Value) => void;
};

export type QuickSave<Value> = {
  /** What the button shows. */
  value: Value;
  /** The button of `on` was pressed: on, or off when it was on already. */
  press: (on: Value, off: Value) => void;
  /** Something here is newer than the page. */
  ahead: boolean;
  /** The last press could not be saved. */
  failed: boolean;
};

/** COPY 5.1: one of these toasts at a time, a new one replaces the old. */
let closeToast: (() => void) | undefined;

const hasPanel = () => /[?&](?:add|panel|event|class|edit|activity)=/.test(location.search);

/**
 * Next.js loads the whole page again when the address changes during a refresh that began with a panel in it
 * (docs/handoffs/2026-12-28-ui-shell-and-forms.md). So a press inside a panel waits until the panel has closed.
 */
export function whenNoPanel(run: () => void): void {
  if (!hasPanel()) {
    run();
    return;
  }
  const navigation = (window as { navigation?: EventTarget }).navigation;
  const look = () => {
    if (hasPanel()) return;
    navigation?.removeEventListener("currententrychange", look);
    removeEventListener("popstate", look);
    setTimeout(run, 40);
  };
  navigation?.addEventListener("currententrychange", look);
  addEventListener("popstate", look);
}

/** Nothing was typed here, so the offline text of the forms would not be true. */
const reason = (error: ApiFailure): string =>
  error.code === "offline" ? "You are offline. Try again when you are connected." : error.message;

/**
 * The new value shows at once and is saved after. Presses that come while a request is running wait for it, and only
 * the last one counts. A failure brings back what the server has. Undo keeps working when the button is gone,
 * because the page may drop a row that is done.
 */
export function useQuickSave<Value extends string | boolean | null, Answer>(
  options: QuickSaveOptions<Value, Answer>,
): QuickSave<Value> {
  const { saved } = options;
  const router = useRouter();
  /** Null: the page is up to date. */
  const [shown, setShown] = useState<{ value: Value } | null>(null);
  const [failed, setFailed] = useState(false);
  const line = useRef({ server: saved, wanted: saved, running: false, last: undefined as Value | undefined, at: -Infinity });
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  useEffect(warmUp, []);

  useEffect(() => {
    if (!shown) Object.assign(line.current, { server: saved, wanted: saved });
  }, [saved, shown]);

  const show = useCallback((value: Value) => {
    setShown({ value });
    latest.current.onShow?.(value);
  }, []);

  const settle = useCallback(async function run(): Promise<void> {
    const l = line.current;
    if (l.running) return;
    l.running = true;
    const before = l.server;
    let answer: Answer | undefined;
    let error: ApiFailure | undefined;
    while (l.wanted !== l.server && !error) {
      const to = l.wanted;
      const result = await latest.current.send(to);
      if (result.ok) {
        l.server = to;
        answer = result.data;
      } else error = result.error;
    }
    const now = l.server;
    l.wanted = now;
    l.running = false;

    if (error) {
      show(now);
      setFailed(true);
      closeToast?.();
      closeToast = toast({ tone: "problem", title: reason(error) });
    } else if (now !== before && answer !== undefined) {
      const { undo, ...words } = latest.current.say(now, answer);
      const back = () => {
        l.wanted = before;
        show(before);
        void run();
      };
      closeToast?.();
      closeToast = toast({ ...words, duration: 8000, ...(undo && { action: { label: "Undo", onClick: back } }) });
    }
    if (error && now === before && error.code !== "not_found") {
      setShown(null); // the page is right, and offline a refresh would only lead to the browser's own error page
      return;
    }
    // In one transition, so the button keeps its value until the page has caught up. A newer press stays on top.
    whenNoPanel(() =>
      startTransition(() => {
        router.refresh();
        setShown((old) => (l.running ? old : null));
      }),
    );
  }, [router, show]);

  const press = useCallback(
    (on: Value, off: Value) => {
      const l = line.current;
      const time = performance.now();
      const same = l.last === on && time - l.at < SAME_PRESS_MS;
      l.last = on;
      l.at = time;
      if (same) return;
      l.wanted = l.wanted === on ? off : on;
      setFailed(false);
      show(l.wanted);
      void settle();
    },
    [settle, show],
  );

  return { value: shown ? shown.value : saved, press, ahead: shown !== null, failed };
}
