import { AddButton } from "./AddButton";
import type { Day } from "./load";
import styles from "./today.module.css";

/** Takes the place of every section while there is nothing at all. */
export async function EmptyDay({ day }: { day: Day }) {
  if (!(await day.empty)) return null;
  return (
    <section aria-labelledby="empty-title" className={styles.empty}>
      <h2 id="empty-title">Your day will show here</h2>
      <p>Start with your courses. Then add class times and deadlines.</p>
      <div className={styles.emptyActions}>
        <AddButton kind="course" accent />
        <AddButton kind="assignment" />
      </div>
    </section>
  );
}
