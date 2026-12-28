"use client";

import { useId } from "react";
import { IconButton } from "./Button";
import { cx } from "./cx";
import styles from "./ThemeToggle.module.css";
import { switchTheme, useIsDark } from "./themeSwitch";

/** Sun to moon, drawn from the theme tokens, so the first paint is right without asking the browser. */
function Icon() {
  const id = useId();
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <mask id={id} maskUnits="userSpaceOnUse" x="-4" y="-4" width="32" height="32">
        <rect x="-4" y="-4" width="32" height="32" fill="#fff" />
        <circle className={styles.bite} cx="17.5" cy="7" r="7.2" />
      </mask>
      <g mask={`url(#${id})`}>
        <circle className={styles.disc} cx="12" cy="12" r="5.2" />
      </g>
      <path
        className={styles.rays}
        d="M12 1.6V3.8M12 20.2V22.4M1.6 12H3.8M20.2 12H22.4M4.65 4.65 6.2 6.2M17.8 17.8 19.35 19.35M4.65 19.35 6.2 17.8M17.8 6.2 19.35 4.65"
      />
    </svg>
  );
}

export type ThemeToggleProps = {
  /** `icon` for a top bar. `row` for the account menu: icon, "Dark theme", and On or Off. */
  look?: "icon" | "row";
  className?: string;
};

/** The `Dark theme` switch. The theme spreads in a circle from it. */
export function ThemeToggle({ look = "icon", className }: ThemeToggleProps) {
  const dark = useIsDark();
  if (look === "icon") {
    return (
      <IconButton label="Dark theme" role="switch" aria-checked={dark} className={className} onClick={(event) => switchTheme(event.currentTarget)}>
        <Icon />
      </IconButton>
    );
  }
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark theme"
      className={cx(styles.row, className)}
      onClick={(event) => switchTheme(event.currentTarget.querySelector("svg"))}
    >
      <Icon />
      <span className={styles.name}>Dark theme</span>
      <span className={styles.words}>
        <span className={styles.on}>On</span>
        <span className={styles.off}>Off</span>
      </span>
    </button>
  );
}
