"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { cx } from "./cx";
import styles from "./overlay.module.css";
import { placeBeside, setPresence } from "./presence";

export type PopoverTrigger = {
  ref: Ref<HTMLButtonElement>;
  onClick: () => void;
  "aria-expanded": boolean;
  "aria-controls": string;
  "aria-haspopup": "dialog" | "menu";
};

export type PopoverProps = {
  /** Spread the props onto one `Button` or `IconButton`. */
  trigger: (props: PopoverTrigger) => ReactNode;
  /** Names the panel for screen readers. */
  label: string;
  /** The panel. A function gets `close`. */
  children: ReactNode | ((close: () => void) => ReactNode);
  side?: "top" | "bottom";
  align?: "start" | "center" | "end";
  onOpenChange?: (open: boolean) => void;
  className?: string;
};

type BaseProps = PopoverProps & { role: "dialog" | "menu"; onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void };

function Base({ trigger, label, children, side = "bottom", align = "end", onOpenChange, className, role, onKeyDown }: BaseProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  const change = useCallback(
    (next: boolean) => {
      setOpen(next);
      onOpenChange?.(next);
    },
    [onOpenChange],
  );
  const close = useCallback(() => change(false), [change]);

  useEffect(() => {
    const el = panel.current;
    if (!el || !anchor) return;
    setPresence(
      el,
      open,
      () => {
        el.showPopover();
        placeBeside(el, anchor, { side, align });
      },
      () => el.hidePopover(),
    );
    if (!open) return;

    const first = role === "menu" ? el.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)') : null;
    (first ?? el).focus({ preventScroll: true });
    const place = () => placeBeside(el, anchor, { side, align });
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!el.contains(target) && !anchor.contains(target)) close();
    };
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault(); // a dialog around it stays open
      event.stopPropagation();
      close();
    };
    const left = (event: FocusEvent) => {
      const to = event.relatedTarget as Node | null;
      if (to && !el.contains(to) && !anchor.contains(to)) close();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape, true);
    el.addEventListener("focusout", left);
    window.addEventListener("scroll", place, { passive: true, capture: true });
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape, true);
      el.removeEventListener("focusout", left);
      window.removeEventListener("scroll", place, { capture: true });
      window.removeEventListener("resize", place);
      // Focus goes back to the button, unless it already moved somewhere else on purpose.
      if (el.contains(document.activeElement)) anchor.focus({ preventScroll: true });
    };
  }, [align, anchor, close, open, role, side]);

  return (
    <>
      {trigger({
        ref: setAnchor,
        onClick: () => change(!open),
        "aria-expanded": open,
        "aria-controls": id,
        "aria-haspopup": role,
      })}
      <div
        ref={panel}
        id={id}
        popover="manual"
        role={role}
        aria-label={label}
        tabIndex={-1}
        className={cx(styles.popover, "glass", className)}
        onKeyDown={onKeyDown}
      >
        {typeof children === "function" ? children(close) : children}
      </div>
    </>
  );
}

/** A small glass panel that grows out of its button. Escape, Tab out or a press outside closes it. */
export function Popover(props: PopoverProps) {
  return <Base {...props} role="dialog" />;
}

export type MenuItem =
  | "rule"
  | {
      label: string;
      icon?: ReactNode;
      /** Either a link or an action. */
      href?: string;
      onSelect?: () => void;
      disabled?: boolean;
      /** Heavier text, for an action that deletes something. Confirm it or offer Undo. */
      strong?: boolean;
    };

export type MenuProps = Omit<PopoverProps, "children"> & { items: readonly MenuItem[] };

/** Actions behind one button. Arrow keys, Home, End and the first letter move through it. */
export function Menu({ items, ...rest }: MenuProps) {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const all = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)')];
    const at = all.indexOf(document.activeElement as HTMLElement);
    const letter = event.key.length === 1 ? event.key.toLowerCase() : "";
    const next =
      event.key === "ArrowDown"
        ? all[(at + 1) % all.length]
        : event.key === "ArrowUp"
          ? all[(at - 1 + all.length) % all.length]
          : event.key === "Home"
            ? all[0]
            : event.key === "End"
              ? all[all.length - 1]
              : letter.trim()
                ? [...all.slice(at + 1), ...all.slice(0, at + 1)].find((el) => el.textContent.trim().toLowerCase().startsWith(letter))
                : undefined;
    if (!next) return;
    event.preventDefault();
    next.focus();
  };

  return (
    <Base {...rest} role="menu" onKeyDown={onKeyDown}>
      {(close) =>
        items.map((item, i) => {
          if (item === "rule") return <div key={i} role="separator" className={styles.rule} />;
          const inner = (
            <>
              {item.icon}
              <span className={cx(item.strong && styles.strong)}>{item.label}</span>
            </>
          );
          return item.href !== undefined ? (
            <Link key={i} role="menuitem" tabIndex={-1} href={item.href} className={styles.item} onClick={close}>
              {inner}
            </Link>
          ) : (
            <button
              key={i}
              type="button"
              role="menuitem"
              tabIndex={-1}
              disabled={item.disabled}
              className={styles.item}
              onClick={() => {
                close();
                item.onSelect?.();
              }}
            >
              {inner}
            </button>
          );
        })
      }
    </Base>
  );
}
