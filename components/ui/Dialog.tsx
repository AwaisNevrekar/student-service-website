"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { prefersReducedMotion } from "../motion/media";
import { IconButton } from "./Button";
import { cx } from "./cx";
import styles from "./overlay.module.css";
import { setPresence } from "./presence";
import { Toaster, toastsFollow } from "./Toast";

export type DialogProps = {
  open: boolean;
  /** Escape, the close button, a press outside, or a swipe down on a sheet. */
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  /** Buttons. Stacked on phones, the last one on top. Mark the safe one of a delete question with
      `data-autofocus`; otherwise the first field, or else the heading, takes focus. */
  footer?: ReactNode;
  size?: "s" | "m" | "l";
  className?: string;
};

function useModal(open: boolean, onClose: () => void, growFromOpener: boolean) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const opener = document.activeElement;
    setPresence(
      el,
      open,
      () => {
        el.showModal();
        // The first field; in a delete question the safe button, marked with `data-autofocus`.
        const first =
          el.querySelector<HTMLElement>("[data-autofocus]") ??
          el.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea") ??
          el.querySelector<HTMLElement>("h2");
        first?.focus({ preventScroll: true });
        if (!growFromOpener || !opener || opener === document.body) return;
        // Offsets ignore the starting transform, so the origin is measured on the final box.
        const from = opener.getBoundingClientRect();
        const x = from.left + from.width / 2 - el.offsetLeft;
        const y = from.top + from.height / 2 - el.offsetTop;
        el.style.setProperty("transform-origin", `${x}px ${y}px`);
      },
      () => {
        el.close();
        el.style.removeProperty("--drag");
        toastsFollow(el, "closed");
      },
    );
    toastsFollow(el, open ? "open" : "closing");
  }, [growFromOpener, open]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Escape is taken here and not from `cancel`: in a date field Chrome sends `cancel` twice, and the second one
    // cannot be prevented.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || (event.target as Element).closest("dialog") !== el) return;
      event.preventDefault();
      if (!event.repeat) close.current();
    };
    // The Back gesture on Android.
    const onCancel = (event: Event) => {
      if (event.target !== el) return; // a file or date picker inside
      event.preventDefault();
      close.current();
    };
    // Only a press that starts on the backdrop counts, not a text selection that ends there.
    const onPress = (event: PointerEvent) => {
      if (event.target !== el) return;
      const box = el.getBoundingClientRect();
      const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
      if (!inside) close.current();
    };
    el.addEventListener("keydown", onKey);
    el.addEventListener("cancel", onCancel);
    el.addEventListener("pointerdown", onPress);
    return () => {
      el.removeEventListener("keydown", onKey);
      el.removeEventListener("cancel", onCancel);
      el.removeEventListener("pointerdown", onPress);
      if (el.open) el.close();
      // React runs effects twice in development. Without this, a dialog that is open from the start would stay hidden.
      el.dataset.state = "closed";
      toastsFollow(el, "closed");
    };
  }, []);
  return ref;
}

function Parts({ id, title, description, children, footer, onClose }: Omit<DialogProps, "open" | "size" | "className"> & { id: string }) {
  return (
    <>
      <header className={styles.head}>
        <div className={styles.headText}>
          <h2 id={`${id}-title`} tabIndex={-1} className="text-xl outline-none">
            {title}
          </h2>
          {description ? (
            <p id={`${id}-text`} className={styles.description}>
              {description}
            </p>
          ) : null}
        </div>
        <IconButton label="Close" onClick={onClose}>
          <X aria-hidden="true" />
        </IconButton>
      </header>
      {children ? <div className={styles.body}>{children}</div> : null}
      {footer ? <footer className={styles.foot}>{footer}</footer> : null}
      <Toaster inDialog />
    </>
  );
}

const sizes = { s: styles.sizeS, m: styles.sizeM, l: styles.sizeL };

/** A question or a short form in the middle of the screen. Grows out of the button that opened it. */
export function Dialog({ open, onClose, size = "m", className, ...parts }: DialogProps) {
  const id = useId();
  const ref = useModal(open, onClose, true);
  return (
    <dialog
      ref={ref}
      className={cx(styles.dialog, sizes[size], "mat-card raise-l", className)}
      aria-labelledby={`${id}-title`}
      aria-describedby={parts.description ? `${id}-text` : undefined}
    >
      <Parts id={id} onClose={onClose} {...parts} />
    </dialog>
  );
}

/** For adding and editing. Rises from the bottom on phones, slides in from the right from 1024 px. */
export function Sheet({ open, onClose, className, ...parts }: Omit<DialogProps, "size">) {
  const id = useId();
  const ref = useModal(open, onClose, false);
  const drag = useRef({ start: 0, last: 0, time: 0, speed: 0 });

  const onDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion()) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { start: event.clientY, last: event.clientY, time: event.timeStamp, speed: 0 };
    ref.current?.setAttribute("data-dragging", "");
  };
  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const d = drag.current;
    const seconds = Math.max(1, event.timeStamp - d.time) / 1000;
    d.speed = d.speed * 0.6 + ((event.clientY - d.last) / seconds) * 0.4;
    d.last = event.clientY;
    d.time = event.timeStamp;
    const distance = event.clientY - d.start;
    // Down follows the finger exactly; up resists.
    ref.current?.style.setProperty("--drag", `${distance > 0 ? distance : distance * 0.18}px`);
  };
  const onUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el?.hasAttribute("data-dragging")) return;
    el.removeAttribute("data-dragging");
    const distance = event.clientY - drag.current.start;
    if (event.type === "pointerup" && (distance > el.offsetHeight * 0.32 || drag.current.speed > 700)) onClose();
    else el.style.setProperty("--drag", "0px");
  };

  return (
    <dialog
      ref={ref}
      className={cx(styles.sheet, "mat-card raise-l", className)}
      aria-labelledby={`${id}-title`}
      aria-describedby={parts.description ? `${id}-text` : undefined}
    >
      <div className={styles.grip} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
      <Parts id={id} onClose={onClose} {...parts} />
    </dialog>
  );
}
