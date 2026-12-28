import { CircleCheck, ClockAlert } from "lucide-react";
import { KIND_ICONS } from "@/components/forms/kinds";
import { CoursePattern } from "@/components/ui/CoursePattern";
import { cx } from "@/components/ui/cx";
import styles from "./chip.module.css";
import { spokenItem, type Item } from "./items";
import { openItem } from "./open";

export type ItemChipProps = {
  item: Item;
  /** `line`: one line in a day of the month, where the day itself is the stop of the Tab key and the list beside the
      grid has the same items. `slip`: a small card in a column of the week. */
  look: "line" | "slip";
};

/** One item on the grid: a slip with the hatch of its course as the spine. Its words are read out in full. */
export function ItemChip({ item, look }: ItemChipProps) {
  const { kind, title, course, done, late, lesson, end } = item;
  const Icon = done ? CircleCheck : late ? ClockAlert : KIND_ICONS[kind];
  const words = spokenItem(item);
  const mark = lesson?.attendance?.status;
  const facts = [
    done ? "Done" : late ? "Past due" : mark === "attended" ? "Attended" : mark === "missed" ? "Missed" : "",
    end ? `to ${end}` : "",
    lesson ? "" : (course?.code ?? ""),
  ].filter(Boolean);
  return (
    <button
      type="button"
      tabIndex={look === "line" ? -1 : undefined}
      className={cx(styles.chip, styles[look])}
      data-item={item.id}
      data-kind={kind}
      data-done={done ? "" : undefined}
      data-late={late ? "" : undefined}
      aria-label={words}
      title={look === "line" ? words : undefined}
      onClick={(event) => {
        event.stopPropagation(); // the day under it would be selected
        openItem(item);
      }}
    >
      {course ? (
        <span className={styles.spine}>
          <CoursePattern pattern={course.pattern} size="fill" />
        </span>
      ) : null}
      <span className={styles.text}>
        <span className={styles.title}>
          <Icon className={styles.icon} aria-hidden="true" />
          {lesson && course?.code ? course.code : title}
        </span>
        {look === "slip" ? facts.map((fact) => <span key={fact} className={styles.fact}>{fact}</span>) : null}
      </span>
    </button>
  );
}
