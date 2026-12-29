import { Check, CircleCheck, ClockAlert, X } from "lucide-react";
import { useId, type ReactNode } from "react";
import { MarkClass } from "@/components/attendance/MarkClass";
import { KIND_ICONS } from "@/components/forms/kinds";
import { CoursePattern } from "@/components/ui/CoursePattern";
import { RuledRow } from "@/components/ui/RuledRow";
import { StatusTag } from "@/components/ui/Status";
import { EVENT_WORDS } from "@/lib/schemas/events";
import { timeWords, type Item } from "./items";
import { openItem } from "./open";
import styles from "./rows.module.css";

export type ItemRowProps = {
  item: Item;
  /** Puts `Attended` and `Missed` on the row of a weekly class. Only for days up to today. */
  canMark?: boolean;
};

/** One line of the day's card: the time in the margin, then what it is. The whole line opens it. */
export function ItemRow({ item, canMark = false }: ItemRowProps) {
  const { kind, title, course, location, start, end, done, lesson } = item;
  const Icon = KIND_ICONS[kind];
  const timeId = useId();
  return (
    <RuledRow
      className={styles.row}
      done={done}
      lead={
        <span className={styles.time}>
          <span id={timeId} className="sr-only">
            {timeWords(item)}
          </span>
          <span aria-hidden="true">{start ?? "All day"}</span>
          {start && end ? (
            <span aria-hidden="true" className={styles.until}>
              {end}
            </span>
          ) : null}
        </span>
      }
      title={
        <button type="button" aria-describedby={timeId} className={styles.open} data-item={item.id} onClick={() => openItem(item)}>
          {title}
        </button>
      }
      meta={
        <>
          <span className={styles.fact}>
            <Icon aria-hidden="true" />
            {EVENT_WORDS[kind]}
          </span>
          {course && (course.code || !lesson) ? (
            <span className={styles.fact}>
              <CoursePattern pattern={course.pattern} />
              {course.code || course.name}
            </span>
          ) : null}
          {location ? <span className={styles.fact}>{location}</span> : null}
        </>
      }
      trailing={canMark && lesson ? <Marks item={item} /> : statusOf(item)}
    />
  );
}

function statusOf({ done, late, lesson }: Item): ReactNode {
  if (done) {
    return (
      <StatusTag tone="quiet" icon={<CircleCheck />}>
        Done
      </StatusTag>
    );
  }
  if (late) {
    return (
      <StatusTag tone="strong" icon={<ClockAlert />}>
        Past due
      </StatusTag>
    );
  }
  if (!lesson?.attendance) return undefined;
  const attended = lesson.attendance.status === "attended";
  return (
    <StatusTag tone="quiet" icon={attended ? <Check /> : <X />}>
      {attended ? "Attended" : "Missed"}
    </StatusTag>
  );
}

function Marks({ item: { lesson, title, start } }: { item: Item }) {
  if (!lesson) return null;
  const { courseId, meetingId, heldOn, attendance } = lesson;
  return (
    <div className={styles.marks}>
      <MarkClass courseId={courseId} meetingId={meetingId} heldOn={heldOn} record={attendance} courseName={title} time={start ?? undefined} />
    </div>
  );
}
