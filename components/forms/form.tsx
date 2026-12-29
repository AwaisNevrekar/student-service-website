"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import type { z } from "zod";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { useAsyncButton } from "@/components/ui/useAsyncButton";
import { warmUp, type ApiFailure, type ApiResult } from "@/lib/client/api";
import { useFormSheet } from "./FormSheet";
import styles from "./forms.module.css";

/** What the four forms share: values, checking, saving, the bar of buttons. */

/* ---- Values ---- */

export type Draft = Record<string, unknown>;
type DraftStore = readonly [Draft, (change: (old: Draft) => Draft) => void];

const CHOICES: ReadonlySet<string> = new Set([
  "allDay", "category", "componentId", "courseId", "date", "dueTime", "endDate", "endTime",
  "ongoing", "pattern", "reminderOffsets", "scoredOn", "startDate", "startTime",
]);

const DraftContext = createContext<DraftStore | null>(null);

/** Add puts one draft round its forms, so a change of kind keeps what the next kind also has. */
export const DraftProvider = DraftContext;

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * `defaults` may change while the form is open (a part is chosen, the courses arrive, the start moves). A field
 * the student has not touched follows them; a field they touched keeps their value.
 */
export function useValues<V extends object>(start: V | ((typed: Partial<V>) => V)) {
  const shared = useContext(DraftContext);
  const own = useState<Draft>({});
  const [draft, setDraft] = shared ?? own;
  const defaults = typeof start === "function" ? start(draft as Partial<V>) : start;
  const mine = Object.fromEntries(Object.entries(draft).filter(([key]) => key in defaults)) as Partial<V>;
  const values: V = { ...defaults, ...mine };
  /** Undefined gives a field back to its default. */
  const set = (change: Partial<V>) =>
    setDraft((old) => Object.fromEntries(Object.entries({ ...old, ...change }).filter(([, value]) => value !== undefined)));
  /** Forgets everything but these. */
  const clear = (keep: readonly (keyof V & string)[]) =>
    setDraft((old) => Object.fromEntries(Object.entries(old).filter(([key]) => keep.some((name) => name === key))));
  const changed = Object.entries(draft).filter(([key, value]) =>
    key in defaults ? !same(value, defaults[key as keyof V]) : value !== "",
  );
  // In Add only typed text is worth a question, also text for another kind. A choice is one press to make again.
  const dirty = changed.some(([key]) => !shared || !CHOICES.has(key));
  return { values, set, clear, dirty };
}

/** "82,5" and "82.5" are the same number. Empty is undefined; anything else that is no number is NaN. */
export function toNumber(text: string): number | undefined {
  const plain = text.trim().replace(",", ".");
  return plain === "" ? undefined : Number(plain);
}

/** A saved number for its field. Null and undefined are an empty field. */
export const toText = (value: number | null | undefined): string => (value == null ? "" : String(value));

/* ---- Checking and saving ---- */

/** Field name of the form to its message. */
export type Errors = Record<string, string>;

export type Checked<Body> = { ok: true; body: Body } | { ok: false; errors: Errors };

/** Runs the route's own schema. `rename` turns a field of the route into the field of the form that shows it. */
export function checkWith<Body extends object>(
  schema: z.ZodType,
  body: Body,
  rename: Record<string, string> = {},
  first: Errors = {},
): Checked<Body> {
  const errors: Errors = { ...first };
  const answer = schema.safeParse(body);
  for (const issue of answer.success ? [] : answer.error.issues) {
    const field = issue.path.join(".");
    errors[rename[field] ?? field] ??= issue.message;
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, body };
}

export type FormOptions<Body, Saved> = {
  check: () => Checked<Body>;
  send: (body: Body) => Promise<ApiResult<Saved>>;
  rename?: Record<string, string>;
  dirty: boolean;
  /** False while something the check needs is still on its way. A press on Save waits for it, and is not lost. */
  ready?: boolean;
  /** After saving. `again` means the form stays open for the next one. */
  onSaved: (saved: Saved, again: boolean) => void;
};

export type FormControl = {
  id: string;
  errors: Errors;
  failure: ApiFailure | null;
  /** Call it with the names of the fields that changed: an answer of the server about them is out of date. */
  touched: (names: readonly string[]) => void;
  save: (again: boolean) => void;
  /** Loading or done, for each button. */
  states: { once: "idle" | "loading" | "success"; again: "idle" | "loading" | "success" };
};

/** Errors show after the first try to save, and then follow the typing. The first one takes the focus. */
export function useSave<Body, Saved>(options: FormOptions<Body, Saved>): FormControl {
  const { check, rename = {}, dirty, ready = true } = options;
  const id = useId();
  const sheet = useFormSheet();
  const once = useAsyncButton();
  const again = useAsyncButton();
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState<Errors>({});
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [missed, setMissed] = useState(0);

  const setDirty = sheet?.setDirty;
  useEffect(() => {
    setDirty?.(dirty);
  }, [dirty, setDirty]);
  useEffect(warmUp, []);

  /** What the form holds now, also for a press that had to wait. */
  const latest = useRef(options);
  const waiting = useRef<(() => void)[]>([]);
  useEffect(() => {
    latest.current = options;
    if (ready) for (const go of waiting.current.splice(0)) go();
  });

  useEffect(() => {
    if (missed === 0) return;
    const form = document.getElementById(id);
    // A field in the closed group shows first, then it can take the focus.
    const field = form?.querySelector<HTMLElement>("[aria-invalid='true'], [data-invalid] button, [data-invalid] input");
    field?.focus();
    field?.scrollIntoView({ block: "nearest" });
  }, [id, missed]);

  const checked = tried ? check() : null;
  const errors = { ...refused, ...(checked && !checked.ok ? checked.errors : {}) };

  const run = async (stay: boolean): Promise<boolean> => {
    setFailure(null);
    setRefused({});
    if (latest.current.ready === false) await new Promise<void>((go) => waiting.current.push(go));
    const { send, onSaved } = latest.current;
    const now = latest.current.check();
    if (!now.ok) {
      setTried(true);
      setMissed((n) => n + 1);
      return false;
    }
    const answer = await send(now.body);
    if (!answer.ok) {
      const fields = Object.entries(answer.error.fields).map(([field, message]) => [rename[field] ?? field, message] as const);
      setRefused(Object.fromEntries(fields));
      setFailure(answer.error);
      if (fields.length > 0) setMissed((n) => n + 1);
      return false;
    }
    setTried(false);
    if (!stay) sheet?.release();
    onSaved(answer.data, stay);
    return true;
  };

  return {
    id,
    errors,
    failure,
    touched: (names) => {
      if (names.some((name) => name in refused)) {
        setRefused((old) => Object.fromEntries(Object.entries(old).filter(([name]) => !names.includes(name))));
      }
    },
    save: (stay) => {
      if (once.state !== "loading" && again.state !== "loading") void (stay ? again : once).run(() => run(stay));
    },
    states: { once: once.state, again: again.state },
  };
}

/**
 * For after a save. The panel closes first, then the page is read again: the other way round, going back in the
 * history would throw the new page away. Without `close` the
 * form stays open, and the page waits until its sheet closes.
 */
export function useAfterSave() {
  const router = useRouter();
  const sheet = useFormSheet();
  return useCallback(
    (close?: () => void) => {
      if (sheet) {
        sheet.refreshOnClose();
        close?.();
        return;
      }
      const refresh = () => {
        removeEventListener("popstate", refresh);
        clearTimeout(timer);
        setTimeout(() => router.refresh(), 40);
      };
      const timer = setTimeout(refresh, close ? 150 : 0);
      addEventListener("popstate", refresh);
      close?.();
    },
    [router, sheet],
  );
}

/* ---- The form element and its bar ---- */

export type FormFrameProps = {
  control: FormControl;
  /** `Save`, or `Save changes` for something that is already there. */
  saveLabel: string;
  /** Adds the second button. */
  canRepeat?: boolean;
  /** At the start of the bar, usually a `DeleteButton`. */
  extra?: ReactNode;
  /** What was just added, while the form stays open. */
  added?: ReactNode;
  children: ReactNode;
};

export function FormFrame({ control, saveLabel, canRepeat = false, extra, added, children }: FormFrameProps) {
  const { id, failure, save, states } = control;
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    save(false);
  };
  // In a text area the browser scrolls to the cursor only, and leaves the rest behind the bar.
  const onFocus = ({ target }: FocusEvent) => {
    if (target instanceof HTMLTextAreaElement) target.scrollIntoView({ block: "nearest" });
  };
  return (
    <form id={id} noValidate className={styles.form} onSubmit={onSubmit} onFocus={onFocus}>
      <div className={styles.fields}>{children}</div>
      <div className={`${styles.bar} mat-card`}>
        <FormError error={failure} />
        <p role="status" className={styles.added}>
          {added}
        </p>
        <div className={styles.buttons}>
          {extra ? <div className={styles.extra}>{extra}</div> : null}
          {canRepeat ? (
            <Button state={states.again} onClick={() => save(true)}>
              Save and add another
            </Button>
          ) : null}
          <Button type="submit" variant="accent" state={states.once}>
            {saveLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}

/** Puts the cursor back in the first field after "Save and add another". */
export function useFirstField() {
  const [round, setRound] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (round > 0) field.current?.focus();
  }, [round]);
  return { field, focusFirst: () => setRound((n) => n + 1) };
}

/** Optional fields behind one button. An error inside opens it. */
export function MoreOptions({ names, errors, startOpen = false, children }: {
  /** The fields inside, by the name their error has. */
  names: readonly string[];
  errors: Errors;
  startOpen?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const [chosen, setChosen] = useState(startOpen);
  const wrong = Object.keys(errors).some((key) => names.some((name) => key === name || key.startsWith(`${name}.`)));
  const open = chosen || wrong;
  return (
    <div className={styles.more}>
      <Button variant="ghost" size="s" aria-expanded={open} aria-controls={id} className={styles.moreButton} onClick={() => setChosen(!open)}>
        <span className={styles.sign} aria-hidden="true" />
        {open ? "Fewer options" : "More options"}
      </Button>
      <div id={id} className={styles.fold} data-open={open ? "" : undefined}>
        <div className={styles.foldInner}>
          <div className={styles.fields}>{children}</div>
        </div>
      </div>
    </div>
  );
}
