"use client";

import { CircleCheck, TriangleAlert, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { focusHeading, focusPanelTitle } from "@/lib/client/focus";
import { Button, IconButton } from "./Button";
import { cx } from "./cx";
import styles from "./overlay.module.css";

/** On screen, without an action. */
const SHORT_MS = 5000;
/** With an action there is no timer, so nobody has to be quick. From here on it goes when the student does something else. */
const PATIENT_MS = 8000;
/** After a save a panel needs a moment before it begins to close, and a screen reader one to find the page again. */
const SETTLE_MS = 120;
/** A toast that has to move sooner than this may not have been read out yet. */
const HEARD_MS = 400;

export type ToastOptions = {
  title: string;
  description?: string;
  /** `problem` changes the icon and is announced at once. */
  tone?: "done" | "problem";
  /** One action, usually Undo. The toast then stays until it is used, dismissed or replaced, the page changes, or, after
      8 seconds, the student presses or scrolls somewhere else with a pointer. */
  action?: { label: string; onClick: () => void };
  /** Milliseconds on screen, for a toast without an action. Default 5000. */
  duration?: number;
};

type Clock = { shownAt: number; left: number; since: number; timer?: ReturnType<typeof setTimeout> };
type Entry = ToastOptions & {
  id: number;
  /** `waiting`: a dialog is about to close, and nobody could hear or press what is drawn there now. */
  state: "waiting" | "shown" | "leaving";
  /** It was drawn somewhere else before, so it does not enter again and is not read out again. */
  moved: boolean;
  /** One object for its whole life. Its time goes on when it moves. */
  clock: Clock;
};

/* ---- The list ---- */

let entries: readonly Entry[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const none: readonly Entry[] = [];

function set(next: readonly Entry[]) {
  entries = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function dismiss(id: number) {
  const entry = entries.find((e) => e.id === id);
  if (!entry || entry.state === "leaving") return;
  if (entry.state === "waiting") {
    set(entries.filter((e) => e !== entry));
    return;
  }
  set(entries.map((e) => (e === entry ? { ...e, state: "leaving" } : e)));
  setTimeout(() => set(entries.filter((e) => e.id !== id)), 200);
}

/** Call from any browser code. One at a time, a new one takes the place of the old. Returns a function that closes it. */
export function toast(options: ToastOptions): () => void {
  const id = nextId++;
  for (const old of entries) dismiss(old.id);
  const left = options.action ? Infinity : (options.duration ?? SHORT_MS);
  set([...entries, { ...options, id, state: "waiting", moved: false, clock: { shownAt: 0, left, since: 0 } }]);
  settle(dialogs.length > 0 ? SETTLE_MS : 0);
  return () => dismiss(id);
}

function run(id: number, clock: Clock) {
  stop(clock);
  if (clock.left === Infinity) return;
  clock.since = performance.now();
  clock.timer = setTimeout(() => dismiss(id), clock.left);
}

function stop(clock: Clock) {
  if (clock.timer === undefined) return;
  clearTimeout(clock.timer);
  clock.timer = undefined;
  clock.left = Math.max(1500, clock.left - (performance.now() - clock.since));
}

/* ---- The one place that draws them ---- */

/** The shell's. */
let page: HTMLElement | null = null;
/** Those of the open dialogs, the innermost last. */
const dialogs: HTMLElement[] = [];
/** Those of dialogs on their way out. Until they are gone, the page behind them cannot be heard or pressed. */
const closing = new Set<HTMLElement>();
let drawing: HTMLElement | null = null;
let settling: ReturnType<typeof setTimeout> | undefined;

/** Shows what waits, once no dialog is closing. */
function settle(wait: number) {
  clearTimeout(settling);
  if (closing.size > 0 || drawing === null) return;
  const show = () => {
    if (!entries.some((e) => e.state === "waiting")) return;
    for (const { state, clock } of entries) if (state === "waiting") clock.shownAt = performance.now();
    set(entries.map((e) => (e.state === "waiting" ? { ...e, state: "shown" } : e)));
  };
  if (wait > 0) settling = setTimeout(show, wait);
  else show();
}

function choosePlace() {
  const next = dialogs.at(-1) ?? page;
  if (next !== drawing) {
    drawing = next;
    const unheard = performance.now() - HEARD_MS;
    set(entries.map((e) => (e.state !== "shown" ? e : e.clock.shownAt > unheard ? { ...e, state: "waiting" } : { ...e, moved: true })));
  }
  settle(SETTLE_MS);
}

/** Everything that calls `showModal()` has a `<Toaster inDialog />` and says here when it opens, begins to close, and is closed. */
export function toastsFollow(dialog: HTMLDialogElement, now: "open" | "closing" | "closed") {
  const place = dialog.querySelector<HTMLElement>(":scope > [data-toasts]");
  if (!place) return;
  const at = dialogs.indexOf(place);
  if (now === "open") {
    closing.delete(place);
    if (at !== -1) return;
    // The top layer keeps the order of opening, so the place has to come after its dialog, every time.
    place.hidePopover?.();
    place.showPopover?.();
    dialogs.push(place);
  } else {
    if (now === "closed") closing.delete(place);
    if (at !== -1) {
      dialogs.splice(at, 1);
      if (now === "closing") closing.add(place);
    } else if (now === "closing") return; // it was never open
  }
  choosePlace();
}

/* ---- Drawing ---- */

function Item({ entry }: { entry: Entry }) {
  const { id, title, description, action, tone = "done", clock } = entry;
  const leaving = entry.state === "leaving";
  const ref = useRef<HTMLDivElement>(null);
  /** What had the focus before it came in here. */
  const from = useRef<EventTarget | null>(null);
  const inside = useRef({ pointer: false, focus: false });

  useEffect(() => {
    run(id, clock);
    return () => stop(clock);
  }, [clock, id]);
  const stay = (what: "pointer" | "focus", on: boolean) => {
    inside.current[what] = on;
    if (inside.current.pointer || inside.current.focus) stop(clock);
    else run(id, clock);
  };

  // Not on `scroll`: the Tab key and a screen reader scroll the page too, on their way here.
  const patient = action !== undefined;
  useEffect(() => {
    if (!patient) return;
    const elsewhere = (event: Event) => {
      const el = ref.current;
      if (!el || performance.now() - clock.shownAt < PATIENT_MS) return;
      if (!el.contains(event.target as Node) && !el.contains(document.activeElement)) dismiss(id);
    };
    document.addEventListener("pointerdown", elsewhere, true);
    document.addEventListener("wheel", elsewhere, { capture: true, passive: true });
    return () => {
      document.removeEventListener("pointerdown", elsewhere, true);
      document.removeEventListener("wheel", elsewhere, { capture: true });
    };
  }, [clock, id, patient]);

  // It goes while a keyboard is in it: the focus returns to where it came from, or else to the heading. Before the browser
  // takes the focus away itself, because of `inert`.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!leaving || !el?.contains(document.activeElement) || !document.activeElement?.matches(":focus-visible")) return;
    const back = from.current;
    if (back instanceof HTMLElement && back !== document.body && back.isConnected) back.focus();
    if (!el.contains(document.activeElement)) return;
    if (el.closest("dialog")) focusPanelTitle(el);
    else focusHeading();
  }, [leaving]);

  return (
    <div
      ref={ref}
      // The next one is already in its place, and a press on this one would undo the wrong thing.
      inert={leaving}
      className={cx(styles.toast, "glass")}
      data-moved={entry.moved ? "" : undefined}
      data-leaving={leaving ? "" : undefined}
      onPointerEnter={() => stay("pointer", true)}
      onPointerLeave={() => stay("pointer", false)}
      onFocus={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) from.current = event.relatedTarget;
        stay("focus", true);
      }}
      onBlur={(event) => stay("focus", event.currentTarget.contains(event.relatedTarget))}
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

/**
 * The signed-in layout has one, and every dialog has one of its own, because behind an open dialog a toast cannot be
 * heard or pressed. Only the innermost draws. Set `--toast-lift` on a parent to clear a bar at the bottom.
 */
export function Toaster({ inDialog = false }: { inDialog?: boolean }) {
  const [me, setMe] = useState<HTMLElement | null>(null);
  const list = useSyncExternalStore(subscribe, () => (me !== null && drawing === me ? entries : none), () => none);

  useEffect(() => {
    if (inDialog || !me) return;
    me.showPopover?.();
    page = me;
    choosePlace();
    return () => {
      page = null;
      choosePlace();
    };
  }, [inDialog, me]);

  // On another page an action would change something that is not in view any more.
  const pathname = usePathname();
  const last = useRef(pathname);
  useEffect(() => {
    if (inDialog || last.current === pathname) return;
    last.current = pathname;
    for (const { id, action } of entries) if (action) dismiss(id);
  }, [inDialog, pathname]);

  const shown = list.filter(({ state }) => state !== "waiting");
  const draw = (which: (entry: Entry) => boolean) => shown.filter(which).map((entry) => <Item key={entry.id} entry={entry} />);
  return (
    <section ref={setMe} data-toasts="" popover="manual" aria-label={shown.length > 0 ? "Messages" : undefined} className={styles.toasts}>
      <div role="status" aria-atomic="false">
        {draw(({ moved, tone }) => !moved && tone !== "problem")}
      </div>
      <div role="alert" aria-atomic="false">
        {draw(({ moved, tone }) => !moved && tone === "problem")}
      </div>
      <div>{draw(({ moved }) => moved)}</div>
    </section>
  );
}
