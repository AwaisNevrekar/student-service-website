import type { ReactNode } from "react";
import { cx } from "./cx";
import styles from "./surface.module.css";

export type ProgressBarProps = {
  label: string;
  /** Keep the label for screen readers only. */
  hideLabel?: boolean;
  value: number;
  max?: number;
  /** What the bar says in words, such as "18 of 24 classes". Shown at the end of the label line. */
  valueText?: string;
  /** A line at this value, for a minimum or a target. Explain it in the text nearby. */
  mark?: number;
  className?: string;
};

const share = (value: number, max: number) => Math.round(Math.max(0, Math.min(1, max > 0 ? value / max : 0)) * 1000) / 10;

/** Drawn with SVG attributes, so the server can render any value under the strict CSP. */
export function ProgressBar({ label, hideLabel = false, value, max = 100, valueText, mark, className }: ProgressBarProps) {
  const percent = share(value, max);
  const at = mark === undefined ? undefined : share(mark, max);
  const words: ReactNode = valueText ?? `${Math.round(percent)}%`;
  return (
    <div className={cx(styles.progress, className)}>
      {hideLabel ? null : (
        <div className={styles.progressTop} aria-hidden="true">
          <span>{label}</span>
          <span className={styles.progressValue}>{words}</span>
        </div>
      )}
      <div
        className={styles.meter}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.max(0, Math.min(max, value))}
        aria-valuetext={typeof words === "string" ? words : undefined}
      >
        <svg className={styles.meterSvg} viewBox="0 0 100 1" preserveAspectRatio="none" aria-hidden="true">
          <rect className={styles.meterFill} width={percent} height="1" />
        </svg>
        {at === undefined ? null : (
          <svg className={styles.meterMark} viewBox="0 0 100 1" preserveAspectRatio="none" aria-hidden="true">
            <path className={styles.meterHalo} d={`M${at} 0V1`} />
            <path className={styles.meterLine} d={`M${at} 0V1`} />
          </svg>
        )}
      </div>
    </div>
  );
}
