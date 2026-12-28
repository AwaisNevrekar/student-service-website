"use client";

import { CircleCheck, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { Button, IconButton } from "./Button";
import { cx } from "./cx";
import styles from "./overlay.module.css";

export type ToastOptions = {
  title: string;
  description?: string;
  /** `problem` changes the icon and is announced at once. */
  tone?: "done" | "problem";
  /** One action, usually Undo. */
  action?: { label: string; onClick: () => void };
  /** Milliseconds on screen. Default 5000, or 8000 with an action. */
  duration?: number;
};

type Entry = ToastOptions & { id: number; leaving: boolean };

let entries: readonly Entry[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const none: readonly Entry[] = [];

function set(next: readonly Entry[]) {
  entries = next;
  for (const listener of listeners) listener();
}

function dismiss(id: number) {
  if (!entries.some((e) => e.id === id && !e.leaving)) return;
  set(entries.map((e) => (e.id === id ? { ...e, leaving: true } : e)));
  setTimeout(() => set(entries.filter((e) => e.id !== id)), 200);
}

/** Call from any browser code. Needs one `<Toaster />` on the page. Returns a function that closes it. */
export function toast(options: ToastOptions): () => void {
  const id = nextId++;
  const waiting = entries.filter((e) => !e.leaving);
  if (waiting.length >= 3 && waiting[0]) dismiss(waiting[0].id);
  set([...entries, { ...options, id, leaving: false }]);
  return () => dismiss(id);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function Item({ entry }: { entry: Entry }) {
  const { id, title, description, action, tone = "done" } = entry;
  const time = entry.duration ?? (action ? 8000 : 5000);
  const left = useRef(time);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const since = useRef(0);

  const resume = () => {
    clearTimeout(timer.current);
    since.current = performance.now();
    timer.current = setTimeout(() => dismiss(id), left.current);
  };
  const pause = () => {
    clearTimeout(timer.current);
    left.current = Math.max(1500, left.current - (performance.now() - since.current));
  };
  useEffect(() => {
    since.current = performance.now();
    timer.current = setTimeout(() => dismiss(id), left.current);
    return () => clearTimeout(timer.current);
  }, [id]);

  return (
    <div
      className={cx(styles.toast, "glass")}
      data-leaving={entry.leaving ? "" : undefined}
      role={tone === "problem" ? "alert" : undefined}
      onPointerEnter={pause}
      onPointerLeave={resume}
      onFocus={pause}
      onBlur={resume}
    >
      {tone === "problem" ? <TriangleAlert aria-hidden="true" /> : <CircleCheck aria-hidden="true" />}
      <div className={styles.toastText}>
        {title}
        {description ? <p className={styles.toastMore}>{description}</p> : null}
      </div>
      {action ? (
        <Button
          size="s"
          onClick={() => {
            dismiss(id);
            action.onClick();
          }}
        >
          {action.label}
        </Button>
      ) : null}
      <IconButton label="Dismiss" onClick={() => dismiss(id)}>
        <X aria-hidden="true" />
      </IconButton>
    </div>
  );
}

/** Mount once in the signed-in layout. Set `--toast-lift` on a parent to clear a bottom tab bar. */
export function Toaster() {
  const list = useSyncExternalStore(subscribe, () => entries, () => none);
  return (
    <div className={styles.toasts} role="status" aria-live="polite">
      {list.map((entry) => (
        <Item key={entry.id} entry={entry} />
      ))}
    </div>
  );
}
