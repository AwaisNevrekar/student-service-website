import Link from "next/link";
import type { ReactNode } from "react";
import { GlidePill } from "../motion/GlidePill";
import styles from "./choice.module.css";
import { cx } from "./cx";

export type TabItem = { id: string; label: string; href: string; icon?: ReactNode };

export type TabsProps = {
  /** Names the group for screen readers, for example "Course sections". */
  label: string;
  items: readonly TabItem[];
  /** The `id` of the open tab, read from the URL. */
  current: string;
  /** Full width with equal parts. */
  fill?: boolean;
  className?: string;
};

/**
 * Tabs that live in the URL, so Back, refresh and sharing work. They are links, and they work
 * without scripts. The marker leaves on the click, before the new content arrives.
 */
export function Tabs({ label, items, current, fill = false, className }: TabsProps) {
  return (
    <nav aria-label={label} className={cx(styles.scroller, className)}>
      <div className={cx(styles.rail, fill && styles.fill)}>
        <GlidePill active={current} />
        {items.map((item) => (
          <Link
            key={item.id}
            href={item.href}
            scroll={false}
            className={styles.item}
            data-glide={item.id}
            data-current={item.id === current ? "" : undefined}
            aria-current={item.id === current ? "page" : undefined}
          >
            {item.icon}
            <span className={styles.text} data-text={item.label}>
              <span>{item.label}</span>
            </span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
