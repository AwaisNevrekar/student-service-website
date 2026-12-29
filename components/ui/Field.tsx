import { ChevronDown, TriangleAlert } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cx } from "./cx";
import styles from "./fields.module.css";

export type FieldText = {
  label: string;
  /** Help under the control. An error takes its place, so nothing moves. */
  hint?: ReactNode;
  /** Printed as it is. Its line is kept free when there is no hint. */
  error?: string;
  /** Adds "(optional)" to the label. */
  optional?: boolean;
};

export type FieldProps = FieldText & {
  /** The id of the control inside. Its hint or error has the id `${id}-note`. */
  id: string;
  className?: string;
  children: ReactNode;
};

/** Label, hint and inline error around one control. The inputs below already include it. */
export function Field({ id, label, hint, error, optional = false, className, children }: FieldProps) {
  return (
    <div className={cx(styles.field, className)}>
      <label htmlFor={id} className={styles.caption}>
        {label}
        {optional ? <span className={styles.optional}> (optional)</span> : null}
      </label>
      {children}
      <div id={`${id}-note`} className={styles.note} aria-live="polite">
        {error ? (
          <p key={error} className={styles.error}>
            <TriangleAlert aria-hidden="true" />
            {error}
          </p>
        ) : (
          hint
        )}
      </div>
    </div>
  );
}

/** The attributes that tie a control to its hint and error. */
export function describe(id: string, { hint, error }: Pick<FieldText, "hint" | "error">) {
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": hint || error ? `${id}-note` : undefined,
  };
}

type Plain<Tag extends "input" | "textarea" | "select"> = Omit<ComponentProps<Tag>, "style" | "children">;

export type TextInputProps = FieldText &
  Plain<"input"> & {
    /** An icon or a short unit before or after the text, such as "%". */
    before?: ReactNode;
    after?: ReactNode;
  };

export function TextInput({ label, hint, error, optional, before, after, className, id, ...rest }: TextInputProps) {
  const auto = useId();
  const key = id ?? auto;
  const numeric = rest.type === "number" || rest.inputMode === "decimal" || rest.inputMode === "numeric";
  return (
    <Field id={key} label={label} hint={hint} error={error} optional={optional} className={className}>
      <div className={styles.well} data-invalid={error ? "" : undefined}>
        {before ? <span className={styles.affix}>{before}</span> : null}
        <input type="text" {...rest} {...describe(key, { hint, error })} className={cx(styles.control, numeric && styles.numeric)} />
        {after ? <span className={styles.affix}>{after}</span> : null}
      </div>
    </Field>
  );
}

export type TextAreaProps = FieldText & Plain<"textarea">;

/** Grows with its text where the browser supports it. */
export function TextArea({ label, hint, error, optional, className, id, ...rest }: TextAreaProps) {
  const auto = useId();
  const key = id ?? auto;
  return (
    <Field id={key} label={label} hint={hint} error={error} optional={optional} className={className}>
      <div className={styles.well} data-invalid={error ? "" : undefined}>
        <textarea rows={4} {...rest} {...describe(key, { hint, error })} className={cx(styles.control, styles.area)} />
      </div>
    </Field>
  );
}

export type SelectProps = FieldText &
  Plain<"select"> & {
    /** `<option>` elements. */
    children: ReactNode;
  };

/** The browser's own select, so phones get their native picker. */
export function Select({ label, hint, error, optional, className, id, children, ...rest }: SelectProps) {
  const auto = useId();
  const key = id ?? auto;
  return (
    <Field id={key} label={label} hint={hint} error={error} optional={optional} className={className}>
      <div className={styles.well} data-invalid={error ? "" : undefined}>
        <select {...rest} {...describe(key, { hint, error })} className={cx(styles.control, styles.select)}>
          {children}
        </select>
        <ChevronDown className={styles.chevron} aria-hidden="true" />
      </div>
    </Field>
  );
}

export type DateTimeInputProps = FieldText &
  Omit<Plain<"input">, "type"> & {
    /** Values are `YYYY-MM-DD`, `HH:MM` or `YYYY-MM-DDTHH:MM`, in the student's local time. */
    kind?: "date" | "time" | "datetime-local";
  };

export function DateTimeInput({ label, hint, error, optional, kind = "date", className, id, ...rest }: DateTimeInputProps) {
  const auto = useId();
  const key = id ?? auto;
  return (
    <Field id={key} label={label} hint={hint} error={error} optional={optional} className={className}>
      <div className={styles.well} data-invalid={error ? "" : undefined}>
        <input {...rest} type={kind} {...describe(key, { hint, error })} className={cx(styles.control, styles.date)} />
      </div>
    </Field>
  );
}

export type CheckboxProps = Omit<ComponentProps<"input">, "style" | "type" | "children"> & {
  label: ReactNode;
  hint?: ReactNode;
};

function Choice({ label, hint, className, id, look, role, ...rest }: CheckboxProps & { look?: string }) {
  const auto = useId();
  const key = id ?? auto;
  return (
    <label className={cx(styles.choice, className)} htmlFor={key}>
      {/* A press on the hint counts too, so it stays in the label. The name is the first line only: the hint is the
          description, and would be read twice. */}
      <input
        {...rest}
        type="checkbox"
        role={role}
        id={key}
        className={look}
        aria-labelledby={hint ? `${key}-label` : undefined}
        aria-describedby={hint ? `${key}-hint` : undefined}
      />
      <span className={styles.choiceText}>
        <span id={hint ? `${key}-label` : undefined}>{label}</span>
        {hint ? (
          <span id={`${key}-hint`} className={styles.hint}>
            {hint}
          </span>
        ) : null}
      </span>
    </label>
  );
}

/** For picking items and for agreeing. */
export function Checkbox(props: CheckboxProps) {
  return <Choice {...props} look={styles.box} />;
}

/** For a setting that applies at once. */
export function Switch(props: CheckboxProps) {
  return <Choice {...props} role="switch" look={styles.track} />;
}
