"use client";

import { TriangleAlert } from "lucide-react";
import { useId, type ReactNode } from "react";
import styles from "./panels.module.css";

export type TilesProps<Value extends string | number> = {
  legend: string;
  /** Checkboxes, or radio buttons for one choice. */
  many?: boolean;
  options: readonly { value: Value; label: string; name?: string; icon?: ReactNode }[];
  chosen: readonly Value[];
  onChange: (chosen: Value[]) => void;
  hint?: string;
  error?: string;
  /** The cursor starts here when the sheet opens. */
  autoFocus?: boolean;
  /** How many stand beside each other on a wide sheet. */
  columns: 2 | 3 | 7;
};

/** A few choices that are all on the table. Unlike the sliding control, nothing has to be chosen yet. */
export function Tiles<Value extends string | number>({ legend, many = false, options, chosen, onChange, hint, error, autoFocus = false, columns }: TilesProps<Value>) {
  const id = useId();
  return (
    <fieldset className={styles.tiles} data-invalid={error ? "" : undefined} aria-describedby={hint || error ? `${id}-note` : undefined}>
      <legend>{legend}</legend>
      <div className={styles.tileGrid} data-columns={columns}>
        {options.map(({ value, label, name, icon }, i) => (
          <label key={value} className={styles.tile}>
            <input
              type={many ? "checkbox" : "radio"}
              name={id}
              className="sr-only"
              data-autofocus={autoFocus && i === 0 ? "" : undefined}
              aria-label={name}
              checked={chosen.includes(value)}
              onChange={(event) => {
                if (!many) onChange([value]);
                else onChange(event.target.checked ? [...chosen, value] : chosen.filter((one) => one !== value));
              }}
            />
            {icon}
            {label}
          </label>
        ))}
      </div>
      <div id={`${id}-note`} className={styles.tileNote} aria-live="polite" data-error={error ? "" : undefined}>
        {error ? (
          <>
            <TriangleAlert aria-hidden="true" />
            {error}
          </>
        ) : (
          hint
        )}
      </div>
    </fieldset>
  );
}
