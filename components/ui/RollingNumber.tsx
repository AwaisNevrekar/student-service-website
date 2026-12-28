import { cx } from "./cx";
import styles from "./RollingNumber.module.css";

export type RollingNumberProps = {
  value: number;
  /** Digits after the point. Default 0. */
  decimals?: number;
  /** Shown right after or before the digits, such as "%". */
  suffix?: string;
  prefix?: string;
  className?: string;
};

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/**
 * A real count that rolls up digit by digit when it appears, and rolls only the digits that
 * change when it updates. Needs no script of its own; inside a `Pop` it rolls again with it.
 */
export function RollingNumber({ value, decimals = 0, suffix = "", prefix = "", className }: RollingNumberProps) {
  const text = new Intl.NumberFormat("en", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
  const characters = [...text];
  return (
    <span className={cx(styles.number, className)}>
      <span className="sr-only">
        {prefix}
        {text}
        {suffix}
      </span>
      {prefix ? <span aria-hidden="true">{prefix}</span> : null}
      {characters.map((character, i) => {
        // Counted from the right, so the units stay the units when a place is added.
        const key = characters.length - i;
        return /\d/.test(character) ? (
          <span key={key} className={styles.window} aria-hidden="true">
            <span className={styles.hold}>0</span>
            <span className={styles.wheel} data-digit={character}>
              {DIGITS.map((digit) => (
                <span key={digit}>{digit}</span>
              ))}
            </span>
          </span>
        ) : (
          <span key={key} aria-hidden="true">
            {character}
          </span>
        );
      })}
      {suffix ? <span aria-hidden="true">{suffix}</span> : null}
    </span>
  );
}
