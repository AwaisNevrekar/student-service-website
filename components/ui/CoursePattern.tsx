import { useId, type ReactNode } from "react";
import { cx } from "./cx";
import styles from "./surface.module.css";

/** Eight hatches in one 8 by 8 tile. Lines run past the tile so the corners join. */
const tiles: ReactNode[] = [
  <path key="0" d="M-2 2 2-2M0 8 8 0M6 10 10 6" />,
  <path key="1" d="M-2 6 2 10M0 0 8 8M6-2 10 2" />,
  <path key="2" d="M2 0V8M6 0V8" />,
  <path key="3" d="M0 2H8M0 6H8" />,
  <path key="4" d="M4 0V8M0 4H8" />,
  <path key="5" d="M0 8 8 0M0 0 8 8" strokeWidth="1.4" />,
  <g key="6" fill="currentColor" stroke="none">
    <circle cx="2" cy="2" r="1.5" />
    <circle cx="6" cy="6" r="1.5" />
  </g>,
  <path key="7" d="M0 6 4 2 8 6" />,
];

export type CoursePatternProps = {
  /** The course's `pattern`, 0 to 7. */
  pattern: number;
  /** `s` beside text, `m` as a swatch, `fill` stretches to its parent. */
  size?: "s" | "m" | "fill";
  /** "Pattern 1" to "Pattern 8", only in the pattern picker. Elsewhere the course name is next to it, so it stays silent. */
  label?: string;
  className?: string;
};

/** Tells courses apart without colour. Always show the course code or name next to it. */
export function CoursePattern({ pattern, size = "s", label, className }: CoursePatternProps) {
  const id = useId();
  const tile = tiles[((Math.trunc(pattern) % 8) + 8) % 8];
  return (
    <svg
      className={cx(styles.pattern, size === "s" ? styles.patternS : size === "m" ? styles.patternM : styles.patternBand, className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="currentColor" strokeWidth="1.7">
            {tile}
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
