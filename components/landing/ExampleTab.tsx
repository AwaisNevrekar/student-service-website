import { cx } from "@/components/ui/cx";
import styles from "./example.module.css";

/** The index tab on an example card. Everything on the card is made up, and the tab says so. */
export function ExampleTab({ className }: { className?: string }) {
  return <p className={cx(styles.tab, "mat-card", className)}>Example</p>;
}
