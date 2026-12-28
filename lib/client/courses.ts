"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { CourseDetail, CourseOverview } from "@/lib/data/courses";
import { api, type ApiFailure } from "./api";

/** The student's courses for a form or a filter in the browser. Pages read `lib/data/courses` instead. */

interface CourseList {
  /** Active courses by name, or null until the first answer. */
  courses: CourseOverview[] | null;
  error: ApiFailure | null;
}

const FRESH_MS = 15_000;
const nothing: CourseList = { courses: null, error: null };
let state: CourseList = nothing;
let loadedAt = -Infinity;
let running: Promise<void> | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Asks again. What is already there stays until the answer comes. */
export function loadCourses(): Promise<void> {
  running ??= (async () => {
    const answer = await api<CourseOverview[]>("GET", "/api/courses", undefined, { stay: true });
    if (answer.ok) loadedAt = performance.now();
    state = answer.ok ? { courses: answer.data, error: null } : { ...state, error: answer.error };
    running = null;
    for (const listener of listeners) listener();
  })();
  return running;
}

/** Loads when the form appears, and not again for a few seconds, so changing the kind in Add costs nothing. */
export function useCourses(): CourseList & { reload: () => void } {
  const list = useSyncExternalStore(subscribe, () => state, () => nothing);
  useEffect(() => {
    if (performance.now() - loadedAt > FRESH_MS) void loadCourses();
  }, []);
  return { ...list, reload: () => void loadCourses() };
}

/** After a course was added, changed or deleted: the next form asks again. */
export function forgetCourses(): void {
  loadedAt = -Infinity;
}

/** One course with its parts and scores, for choosing where a score goes. Null id: nothing to load. */
export function useCourse(courseId: string | null) {
  const [found, setFound] = useState<{ id: string; detail: CourseDetail | null; error: ApiFailure | null } | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!courseId) return;
    const stop = new AbortController();
    void api<CourseDetail>("GET", `/api/courses/${courseId}`, undefined, { stay: true, signal: stop.signal }).then((answer) => {
      if (answer.ok) setFound({ id: courseId, detail: answer.data, error: null });
      else if (answer.error.code !== "aborted") setFound({ id: courseId, detail: null, error: answer.error });
    });
    return () => stop.abort();
  }, [courseId, round]);
  const mine = found?.id === courseId ? found : null;
  const reload = useCallback(() => setRound((n) => n + 1), []);
  return { detail: mine?.detail ?? null, error: mine?.error ?? null, reload };
}
