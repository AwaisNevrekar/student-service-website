"use client";

import { ArchiveRestore } from "lucide-react";
import { Pop } from "@/components/motion/Pop";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CoursePattern } from "@/components/ui/CoursePattern";
import { RuledRow } from "@/components/ui/RuledRow";
import { useAsyncButton } from "@/components/ui/useAsyncButton";
import { focusHeading } from "@/lib/client/focus";
import type { CourseOverview } from "@/lib/data/courses";
import styles from "./courses.module.css";
import { useArchive } from "./useArchive";
import { NO_GRADE, oneDecimal } from "./words";

type Overview = Pick<CourseOverview, "course" | "grade">;

export function ArchivedCourses({ courses }: { courses: readonly Overview[] }) {
  return (
    <Card pad="none" raise="m" className="enter-rise enter-1">
      <Pop as="ul" kind="row" group className={styles.archived}>
        {courses.map((one) => (
          <Row key={one.course.id} {...one} />
        ))}
      </Pop>
    </Card>
  );
}

function Row({ course, grade }: Overview) {
  const setArchived = useArchive(course);
  const { state, run } = useAsyncButton();
  const restore = async (button: HTMLElement): Promise<boolean> => {
    const worked = await setArchived(false);
    if (worked && button === document.activeElement) {
      // The row is about to go away: the one that takes its place takes the focus too.
      const row = button.closest("li");
      const next = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector("button");
      if (next) next.focus({ preventScroll: true });
      else focusHeading();
    }
    return worked;
  };
  return (
    <RuledRow
      href={`/courses/${course.id}`}
      lead={<CoursePattern pattern={course.pattern} size="m" />}
      title={course.name}
      meta={
        <>
          {course.code ? <span>{course.code}</span> : null}
          <span>{grade.state === "graded" ? `Current grade ${oneDecimal(grade.current)}%` : NO_GRADE[grade.state]}</span>
        </>
      }
      trailing={
        <Button
          size="s"
          state={state}
          iconStart={<ArchiveRestore />}
          aria-label={`Restore ${course.name}`}
          onClick={({ currentTarget }) => void run(() => restore(currentTarget))}
        >
          Restore
        </Button>
      }
    />
  );
}
