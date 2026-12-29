"use client";

import { Check } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import quick from "@/components/today/quick.module.css";
import { useQuickSave } from "@/components/today/useQuickSave";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { api } from "@/lib/client/api";
import type { EventWithReminders } from "@/lib/data/events";

/** What was pressed since the page was loaded, by event. */
let marks: ReadonlyMap<string, boolean> = new Map();
const listeners = new Set<() => void>();

function note(eventId: string, done: boolean | undefined): void {
  if (marks.get(eventId) === done) return;
  const next = new Map(marks);
  if (done === undefined) next.delete(eventId);
  else next.set(eventId, done);
  marks = next;
  for (const listener of listeners) listener();
}

/**
 * What the student marked with a `DoneButton`, before the page knows it. A list can rule a title through at the
 * press, and keep the row where it is after the refresh, so that the button to undo it stays.
 */
export const useDoneMarks = (): ReadonlyMap<string, boolean> =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => marks,
    () => marks,
  );

export type DoneButtonProps = { eventId: string; title: string; done: boolean; size?: "s" | "m" };

/** `Mark as done` for an assignment. Pressing it again takes it back. */
export function DoneButton({ eventId, title, done, size = "m" }: DoneButtonProps) {
  const [touched, setTouched] = useState(false);
  const { value, press, ahead, failed } = useQuickSave<boolean, EventWithReminders>({
    saved: done,
    send: (completed) => api<EventWithReminders>("PATCH", `/api/events/${eventId}`, { completed }),
    say: (completed) =>
      completed
        ? { title: "Done. Its reminders are off.", undo: true }
        : { title: "Not done. Its reminders are on again.", undo: false },
    onShow: (completed) => note(eventId, completed),
  });

  // The page says something else, for example after a change in another tab: the page is right.
  useEffect(() => {
    if (!ahead && marks.has(eventId) && marks.get(eventId) !== done) note(eventId, undefined);
  }, [ahead, done, eventId]);

  return (
    <div className={quick.pair}>
      <Button
        size={size}
        aria-pressed={value}
        aria-label={`${value ? "Done" : "Mark as done"}: ${title}`}
        className={cx(quick.key, size === "m" && quick.wide, touched && value && quick.struck)}
        onClick={() => {
          setTouched(true);
          press(true, false);
        }}
      >
        <Check className={quick.tick} aria-hidden="true" />
        <span className={quick.either}>
          <span className={cx(value && quick.away)}>Mark as done</span>
          <span className={cx(!value && quick.away)}>Done</span>
        </span>
      </Button>
      {failed ? <span className={quick.slip}>Not saved. Try again.</span> : null}
    </div>
  );
}
