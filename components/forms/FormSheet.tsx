"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog, Sheet } from "@/components/ui/Dialog";
import styles from "./forms.module.css";

type FormSheetControl = {
  /** The form says whether there is something to lose. */
  setDirty: (dirty: boolean) => void;
  /** Saved or deleted: the sheet may close without a question. */
  release: () => void;
  /** Something was saved: the page behind is read again as soon as the sheet has closed. */
  refreshOnClose: () => void;
};

const Context = createContext<FormSheetControl | null>(null);

/** Null when the form stands on a page of its own. */
export const useFormSheet = (): FormSheetControl | null => useContext(Context);

export type FormSheetProps = {
  open: boolean;
  /** Usually `closePanel`. It is not called while there is something to lose, until the student agrees. */
  onClose: () => void;
  title: string;
  /** The form. It starts afresh every time the sheet opens, and stays to be seen while the sheet closes. */
  children: ReactNode;
  className?: string;
};

/**
 * The sheet for adding and editing. The four forms find it by themselves and tell it when there is unsaved text.
 * Then the close button, Escape, a press outside and Back all ask first (docs/ux/COPY.md section 6). Keep it mounted
 * and change `open`; Back only changes the URL, so a sheet that is thrown away with it could not ask.
 */
export function FormSheet({ open, onClose, title, children, className }: FormSheetProps) {
  const router = useRouter();
  const [round, setRound] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  const [dirty, setDirty] = useState(false);
  const [asking, setAsking] = useState(false);
  const [kept, setKept] = useState({ title, children });

  // What the sheet shows while it closes is the last thing it showed while open.
  if (open && (kept.children !== children || kept.title !== title)) setKept({ title, children });
  const heldBack = !open && dirty;
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open && !heldBack && !asking && !dirty) setRound(round + 1);
  }

  // Back took the panel out of the URL while there was text in it. Put it there again, and ask.
  const address = useRef("");
  useEffect(() => {
    if (open) address.current = location.search;
  });
  useEffect(() => {
    if (!heldBack) return;
    if (location.search !== address.current) history.pushState({ panel: true }, "", `${location.pathname}${address.current}`);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the browser's Back button is the event here
    setAsking(true);
  }, [heldBack]);

  // Closing the tab or reloading: the browser asks in its own words.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);

  const leave = useRef(onClose);
  useEffect(() => {
    leave.current = onClose;
  }, [onClose]);

  const release = useCallback(() => {
    setDirty(false);
    setAsking(false);
  }, []);
  // Not while it is open: when the address changes during a refresh that began with a panel in it, Next.js loads the
  // whole page again. A moment later, so that Back has reached Next.js before the refresh starts.
  const stale = useRef(false);
  const refreshOnClose = useCallback(() => {
    stale.current = true;
  }, []);
  useEffect(() => {
    if (open || dirty || !stale.current) return;
    const timer = setTimeout(() => {
      stale.current = false;
      router.refresh();
    }, 40);
    return () => clearTimeout(timer);
  }, [dirty, open, router]);
  const control = useMemo<FormSheetControl>(() => ({ setDirty, release, refreshOnClose }), [refreshOnClose, release]);

  return (
    <Context value={control}>
      <Sheet
        open={open || heldBack}
        onClose={() => {
          if (dirty) setAsking(true);
          else onClose();
        }}
        title={kept.title}
        className={className}
      >
        <div key={round} className={styles.sheetBody}>
          {kept.children}
        </div>
      </Sheet>
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        title="Leave without saving?"
        description="What you typed will be lost."
        size="s"
        footer={
          <>
            <Button data-autofocus onClick={() => setAsking(false)}>
              Keep editing
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                release();
                leave.current();
              }}
            >
              Leave
            </Button>
          </>
        }
      />
    </Context>
  );
}
