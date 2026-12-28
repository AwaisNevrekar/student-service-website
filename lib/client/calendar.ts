"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { covers, type Span } from "@/components/calendar/range";
import type { Calendar } from "@/lib/data/events";
import { addDays, localDayBounds } from "@/lib/logic/time";
import { api, type ApiFailure } from "./api";

/** The calendar's data in the browser: the range the page came with, and the ones asked for since. */

export interface Loaded {
  span: Span;
  data: Calendar;
}
/** What the server read with the page. A new object after every `router.refresh()`. */
export interface FirstRead extends Loaded {
  /** Different for every read. */
  readId: string;
}

type Entry = Loaded & { fresh: boolean };

const KEEP = 14;
const IDLE_MS = 120;
/** Nearby ranges asked for at the same time. */
const AT_ONCE = 2;
/** Someone holding a key down turns many months a second. Only the one they stop at is asked for. */
const RUSH_MS = 300;

const keyOf = ({ from, days }: Span): string => `${from}+${days}`;

function find(entries: readonly Entry[], span: Span, freshOnly = false): Entry | undefined {
  const all = entries.filter((entry) => covers(entry.span, span));
  return all.find((entry) => entry.fresh) ?? (freshOnly ? undefined : all[0]);
}

/** Pages the browser came back to show an old answer. Every read is only new once. */
const seen = new Set<string>();

/**
 * `want` is what the screen needs now, `nearby` what it may need next, the likeliest first. Those are fetched when
 * nobody waits for anything, and dropped when they are no longer near.
 */
export function useCalendarData(first: FirstRead, want: Span, nearby: readonly Span[], timeZone: string) {
  const [entries, setEntries] = useState<readonly Entry[]>(() => [{ ...first, fresh: true }]);
  const [failed, setFailed] = useState<{ key: string; error: ApiFailure } | null>(null);

  // The page was read again after something was saved. Everything older is still shown until its own answer is here.
  const [readId, setReadId] = useState(first.readId);
  if (readId !== first.readId) {
    setReadId(first.readId);
    setEntries([{ ...first, fresh: true }, ...entries.filter(({ span }) => keyOf(span) !== keyOf(first.span)).map((entry) => ({ ...entry, fresh: false }))]);
    setFailed(null);
  }

  useEffect(() => {
    if (seen.has(first.readId)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the browser's Back button is the event here
      setEntries((old) => old.map((entry) => ({ ...entry, fresh: false })));
      return;
    }
    // Later, because React runs an effect twice in development.
    const timer = setTimeout(() => seen.add(first.readId), 1000);
    return () => clearTimeout(timer);
  }, [first.readId]);

  const running = useRef(new Map<string, AbortController>());
  /** Nearby ranges that did not come. Nobody waits for them, so nobody hears of it until they are needed. */
  const skipped = useRef(new Set<string>());
  const lastAsked = useRef(-Infinity);
  const plan = [want, ...nearby].map(keyOf).join(" ");
  const spans = useRef<readonly Span[]>([]);

  useEffect(() => {
    spans.current = [want, ...nearby];
  });

  // An answer that was asked for before the save would bring the old state back.
  useEffect(() => {
    const active = running.current;
    for (const stop of active.values()) stop.abort();
    active.clear();
    skipped.current.clear();
  }, [readId]);

  useEffect(() => {
    const [needed, ...later] = spans.current;
    if (!needed) return;
    const active = running.current;
    const useful = new Set(plan.split(" "));
    for (const [key, stop] of active) {
      if (useful.has(key)) continue;
      stop.abort();
      active.delete(key);
    }
    const missing = (span: Span) => !find(entries, span, true) && failed?.key !== keyOf(span) && !active.has(keyOf(span));

    const ask = (span: Span) => {
      const key = keyOf(span);
      const stop = new AbortController();
      active.set(key, stop);
      lastAsked.current = performance.now();
      const query = new URLSearchParams({
        from: localDayBounds(span.from, timeZone).start.toISOString(),
        to: localDayBounds(addDays(span.from, span.days), timeZone).start.toISOString(),
      });
      void api<Calendar>("GET", `/api/events?${query}`, undefined, { signal: stop.signal }).then((answer) => {
        if (active.get(key) !== stop) return; // no longer wanted
        active.delete(key);
        if (answer.ok) {
          const entry: Entry = { span, data: answer.data, fresh: true };
          setEntries((old) => [entry, ...old.filter((one) => keyOf(one.span) !== key)].slice(0, KEEP));
        } else if (answer.error.code !== "aborted") {
          skipped.current.add(key);
          if (spans.current[0] && keyOf(spans.current[0]) === key) setFailed({ key, error: answer.error });
        }
      });
    };

    const isNeeded = missing(needed);
    const isWaiting = !find(entries, needed);
    const next = isNeeded
      ? [needed]
      : isWaiting
        ? []
        : later.filter((span) => missing(span) && !skipped.current.has(keyOf(span))).slice(0, Math.max(0, AT_ONCE - active.size));
    if (next.length === 0) return;
    const wait = isNeeded ? (performance.now() - lastAsked.current < RUSH_MS ? 180 : 0) : IDLE_MS;
    const timer = setTimeout(() => next.forEach(ask), wait);
    return () => clearTimeout(timer);
  }, [entries, failed, plan, timeZone]);

  useEffect(() => {
    const active = running.current;
    return () => {
      for (const stop of active.values()) stop.abort();
      active.clear();
    };
  }, []);

  const retry = useCallback(() => {
    skipped.current.clear();
    setFailed(null);
  }, []);
  useEffect(() => {
    addEventListener("online", retry);
    return () => removeEventListener("online", retry);
  }, [retry]);

  const found = find(entries, want);
  return {
    /** The data for `want`, or null while it is on its way. It can hold more days than asked for. */
    data: found?.data ?? null,
    failure: !found && failed?.key === keyOf(want) ? failed.error : null,
    retry,
  };
}
