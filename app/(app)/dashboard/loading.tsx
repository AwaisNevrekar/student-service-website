import { waiting } from "@/components/today/Section";
import styles from "@/components/today/today.module.css";

export default function TodayLoading() {
  return (
    <>
      <div className={`${styles.card} mat-card raise-l`}>
        {waiting.classes}
        {waiting.deadlines}
      </div>
      <div className={styles.cover} data-theme="dark">
        {waiting.attendance}
        {waiting.grades}
        {waiting.activities}
      </div>
    </>
  );
}
