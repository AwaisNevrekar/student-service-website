import Link from "next/link";
import type { ReactNode } from "react";
import { CoursePattern } from "./CoursePattern";
import { cx } from "./cx";
import styles from "./surface.module.css";

export type ChipProps = {
  children: ReactNode;
  icon?: ReactNode;
  /** Shows the course hatch in front. */
  pattern?: number;
  /** `glass` is for chips that float over the page. */
  tone?: "plain" | "glass";
  /** Makes it a filter that lives in the URL. */
  href?: string;
  /** The filter is on. */
  current?: boolean;
  className?: string;
};

/** A short label: a course code, a category, a filter. */
export function Chip({ children, icon, pattern, tone = "plain", href, current = false, className }: ChipProps) {
  const inner = (
    <>
      {pattern !== undefined ? <CoursePattern pattern={pattern} /> : icon}
      <span className={styles.chipText}>{children}</span>
    </>
  );
  if (href !== undefined) {
    return (
      <Link href={href} scroll={false} aria-current={current ? "true" : undefined} className={cx(styles.chip, styles.chipLink, className)}>
        {inner}
      </Link>
    );
  }
  return <span className={cx(styles.chip, tone === "glass" ? "glass-chip" : styles.chipPlain, className)}>{inner}</span>;
}

export type StatusTone = "quiet" | "normal" | "strong";

export type StatusTagProps = {
  /** quiet: plain. normal: outlined. strong: ink fill. docs/ux/COPY.md section 7 says which. */
  tone: StatusTone;
  /** The words. Always needed: the tone and the icon only support them. */
  children: ReactNode;
  /** From `lucide-react`; section 7 names one for every status. */
  icon: ReactNode;
  className?: string;
};

/** A status as icon, words and tone. There is no red, amber or green in this product. */
export function StatusTag({ tone, children, icon, className }: StatusTagProps) {
  return (
    <span className={cx(styles.status, styles[tone], className)}>
      <span className="contents" aria-hidden="true">
        {icon}
      </span>
      <span>{children}</span>
    </span>
  );
}
