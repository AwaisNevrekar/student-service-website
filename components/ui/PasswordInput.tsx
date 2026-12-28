"use client";

import { useId, useState, type ComponentProps } from "react";
import { cx } from "./cx";
import { describe, Field, type FieldText } from "./Field";
import styles from "./fields.module.css";

export type PasswordInputProps = FieldText & Omit<ComponentProps<"input">, "style" | "type" | "children">;

/** Pass `autoComplete="current-password"` or `"new-password"`. Pasting always works. */
export function PasswordInput({ label, hint, error, optional, className, id, ...rest }: PasswordInputProps) {
  const auto = useId();
  const key = id ?? auto;
  const [shown, setShown] = useState(false);
  return (
    <Field id={key} label={label} hint={hint} error={error} optional={optional} className={className}>
      <div className={styles.well} data-invalid={error ? "" : undefined}>
        <input
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
          {...rest}
          {...describe(key, { hint, error })}
          type={shown ? "text" : "password"}
          className={cx(styles.control)}
        />
        <button
          type="button"
          className={styles.reveal}
          aria-label={shown ? "Hide password" : "Show password"}
          data-shown={shown ? "" : undefined}
          aria-controls={key}
          onClick={() => setShown((now) => !now)}
        >
          <svg className={styles.eye} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <g className={styles.lid}>
              <path d="M2.5 12C4.6 7.8 8 5.6 12 5.6s7.4 2.2 9.5 6.4c-2.1 4.2-5.5 6.4-9.5 6.4S4.6 16.2 2.5 12Z" strokeLinejoin="round" />
              <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
            </g>
            <path className={styles.strike} d="M4 4 20 20" />
          </svg>
        </button>
      </div>
    </Field>
  );
}
