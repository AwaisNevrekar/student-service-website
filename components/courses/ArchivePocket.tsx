import { ArrowRight } from "lucide-react";
import Link from "next/link";
import styles from "./courses.module.css";

/** The way to the archived courses: a card that looks out of a cloth pocket at the end of the drawer. */
export function ArchivePocket() {
  return (
    <Link href="/courses?archived=1" className={styles.pocket}>
      <span className={`${styles.pocketCard} mat-card`} data-theme="light">
        Archived courses
        <ArrowRight aria-hidden="true" />
      </span>
      <span className={`${styles.pocketFront} mat-cloth raise-m`} data-theme="dark" />
    </Link>
  );
}
