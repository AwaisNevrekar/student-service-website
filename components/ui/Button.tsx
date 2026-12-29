import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import styles from "./Button.module.css";
import { cx } from "./cx";

export type ButtonVariant = "accent" | "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "s" | "m" | "l";
export type ButtonState = "idle" | "loading" | "success";

type Look = {
  /** `accent` is for the single most important button in view. */
  variant?: ButtonVariant;
  size?: ButtonSize;
};

type Common = Look & {
  /** Full width. */
  block?: boolean;
  /** The icon, or the free end of the button, turns into a spinner and then a tick. */
  state?: ButtonState;
  iconStart?: ReactNode;
  /** Moves a little on hover, for arrows. */
  iconEnd?: ReactNode;
  children: ReactNode;
};

type AsButton = { href?: undefined } & Omit<ComponentProps<"button">, "style" | "children">;
type AsLink = { href: string } & Omit<ComponentProps<typeof Link>, "style" | "children" | "href">;

export type ButtonProps = Common & (AsButton | AsLink);

const spoken: Record<ButtonState, string> = { idle: "", loading: "Working", success: "Done" };

function Mark({ icon, className }: { icon?: ReactNode; className?: string }) {
  return (
    <span className={cx(styles.slot, className)} aria-hidden="true">
      {icon ? <span className={styles.icon}>{icon}</span> : null}
      <span className={styles.spinner} />
      <span className={styles.tick} />
    </span>
  );
}

export function Button({
  variant = "secondary",
  size = "m",
  block = false,
  state: told,
  iconStart,
  iconEnd,
  className,
  children,
  ...rest
}: ButtonProps) {
  const state = told ?? "idle";
  const names = cx(styles.button, styles[variant], styles[size], block && styles.block, className);
  const slot = iconStart ? "start" : iconEnd ? "end" : "free";
  const inner = (
    <>
      {slot === "start" ? <Mark icon={iconStart} /> : null}
      <span className={styles.label}>{children}</span>
      {slot === "end" ? <Mark icon={iconEnd} className={styles.nudge} /> : null}
      {slot === "start" && iconEnd ? (
        <span className={cx(styles.slot, styles.nudge)} aria-hidden="true">
          {iconEnd}
        </span>
      ) : null}
    </>
  );

  if (rest.href !== undefined) {
    return (
      <Link {...rest} className={names}>
        {inner}
      </Link>
    );
  }
  return (
    <>
      {/* Beside the button: inside it, the words would be part of its name. It takes no room, and it stands before the
          button because some layouts give the last one more width. */}
      {told ? (
        <span className="sr-only" role="status">
          {spoken[state]}
        </span>
      ) : null}
      <button
        type="button"
        {...rest}
        className={names}
        data-state={state}
        data-slot={slot}
        aria-busy={state === "loading" || undefined}
        aria-disabled={state === "loading" || rest["aria-disabled"]}
      >
        {inner}
        {slot === "free" ? <Mark className={styles.free} /> : null}
      </button>
    </>
  );
}

type IconLook = Look & {
  /** Read out by screen readers. Say what the button does. */
  label: string;
  /** One icon. */
  children: ReactNode;
};
type IconAsButton = { href?: undefined } & Omit<ComponentProps<"button">, "style" | "children" | "aria-label">;
type IconAsLink = { href: string } & Omit<ComponentProps<typeof Link>, "style" | "children" | "href" | "aria-label">;

export type IconButtonProps = IconLook & (IconAsButton | IconAsLink);

export function IconButton({ label, variant = "ghost", size = "m", className, children, ...rest }: IconButtonProps) {
  const names = cx(styles.button, styles[variant], styles.round, size === "l" && styles.l, className);
  if (rest.href !== undefined) {
    return (
      <Link {...rest} className={names} aria-label={label}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" {...rest} className={names} aria-label={label}>
      {children}
    </button>
  );
}
