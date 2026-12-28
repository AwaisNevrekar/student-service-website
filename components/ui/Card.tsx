import Link from "next/link";
import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";
import styles from "./surface.module.css";

export type CardProps = Omit<HTMLAttributes<HTMLElement>, "style"> & {
  as?: "div" | "section" | "article" | "li" | "aside" | "header" | "footer";
  /** `card` is stock, `cloth` a plum book-cloth panel in both themes, `sunken` a well. */
  material?: "card" | "cloth" | "sunken";
  /** How far it stands off the page. */
  raise?: "s" | "m" | "l";
  pad?: "none" | "s" | "m" | "l";
  /** Shows two more cards underneath. For the one main pile on a screen. */
  stack?: boolean;
  /** 0 to 7. Punches the edge holes and cuts that one open, as on an edge-notched index card.
      Pass the course's `pattern`, so a course keeps its notch everywhere. */
  notch?: number;
  /** Makes the whole card a link. Do not put other links or buttons inside. */
  href?: string;
  children: ReactNode;
};

const pads = { none: styles.padNone, s: styles.padS, m: styles.padM, l: styles.padL };

/** The row of eight punched holes. `open` is the one cut through to the edge. */
function EdgeHoles({ open }: { open: number }) {
  return (
    <svg className={styles.holes} viewBox="0 0 168 20" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => {
        const x = 10.5 + i * 21;
        return i === open ? (
          <g key={i}>
            <path className={styles.hole} d={`M${x - 6.5} 0 L${x - 4.6} 12 A4.6 4.6 0 0 0 ${x + 4.6} 12 L${x + 6.5} 0`} />
            <path className={styles.holeShade} d={`M${x - 6} 1.5 L${x - 4.4} 11`} />
          </g>
        ) : (
          <g key={i}>
            <circle className={styles.hole} cx={x} cy={12} r={4.6} />
            <path className={styles.holeShade} d={`M${x - 4} 12 A4 4 0 0 1 ${x + 2.6} 9`} />
          </g>
        );
      })}
    </svg>
  );
}

export function Card({
  as: Tag = "div",
  material = "card",
  raise = "m",
  pad = "m",
  stack = false,
  notch,
  href,
  className,
  children,
  ...rest
}: CardProps) {
  const surface = material === "sunken" ? "mat-sunken" : cx(material === "cloth" ? "mat-cloth" : "mat-card", `raise-${raise}`);
  const names = cx(
    styles.card,
    pads[pad],
    stack ? styles.stack : surface,
    notch !== undefined && styles.withHoles,
    href !== undefined && styles.lift,
    className,
  );
  const inner = (
    <>
      {stack ? <span className={cx(styles.face, surface)} aria-hidden="true" /> : null}
      {notch !== undefined ? <EdgeHoles open={notch} /> : null}
      {children}
    </>
  );
  const theme = material === "cloth" ? { "data-theme": "dark" } : undefined;
  if (href !== undefined) {
    return (
      <Link {...rest} {...theme} href={href} className={names}>
        {inner}
      </Link>
    );
  }
  return (
    <Tag {...rest} {...theme} className={names}>
      {inner}
    </Tag>
  );
}
