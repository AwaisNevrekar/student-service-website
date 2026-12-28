"use client";

import { useId, useState, type ReactNode } from "react";
import { GlidePill } from "../motion/GlidePill";
import styles from "./choice.module.css";
import { cx } from "./cx";

export type SegmentedOption<Value extends string> = { value: Value; label: string; icon?: ReactNode };

export type SegmentedControlProps<Value extends string> = {
  label: string;
  /** Keep the label for screen readers only. */
  hideLabel?: boolean;
  /** Two to five short options. */
  options: readonly SegmentedOption<Value>[];
  /** Controlled value. Leave out and use `defaultValue` inside a plain form. */
  value?: Value;
  defaultValue?: Value;
  onChange?: (value: Value) => void;
  name?: string;
  /** Full width with equal parts. */
  fill?: boolean;
  className?: string;
};

/** Picks one of a few options. Real radio buttons, so arrow keys and forms work. */
export function SegmentedControl<Value extends string>({
  label,
  hideLabel = false,
  options,
  value,
  defaultValue,
  onChange,
  name,
  fill = false,
  className,
}: SegmentedControlProps<Value>) {
  const auto = useId();
  const [own, setOwn] = useState<Value | undefined>(defaultValue ?? options[0]?.value);
  const current = value ?? own;
  return (
    <fieldset className={cx(styles.group, className)}>
      <legend className={hideLabel ? "sr-only" : cx(styles.legend, "mb-2")}>{label}</legend>
      <div className={cx(styles.rail, fill && styles.fill)}>
        <GlidePill active={current ?? null} />
        {options.map((option) => (
          <label
            key={option.value}
            className={styles.item}
            data-glide={option.value}
            data-current={option.value === current ? "" : undefined}
          >
            <input
              type="radio"
              className="sr-only"
              name={name ?? auto}
              value={option.value}
              checked={option.value === current}
              onChange={() => {
                setOwn(option.value);
                onChange?.(option.value);
              }}
            />
            {option.icon}
            <span className={styles.text} data-text={option.label}>
              <span>{option.label}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
