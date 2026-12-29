"use client";

import { Trash2 } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { CoursePattern } from "@/components/ui/CoursePattern";
import { Dialog } from "@/components/ui/Dialog";
import { FormError } from "@/components/ui/FormError";
import { DateCell, RuledRow } from "@/components/ui/RuledRow";
import { useAsyncButton } from "@/components/ui/useAsyncButton";
import { api, type ApiFailure } from "@/lib/client/api";
import { focusInstead } from "@/lib/client/focus";
import { formatMinute, relativeDayLabel, zonedTimeToUtc } from "@/lib/logic";
import { DAY_NAMES } from "./TimesStep";
import type { AddedCourse, AddedDeadline, ClassTime } from "./types";
import styles from "./welcome.module.css";

/** "Mon, Wed 09:00 to 10:15", one line for each different time. */
function timeLines(times: ClassTime[]): string[] {
  const lines = new Map<string, number[]>();
  for (const { weekday, startMinute, endMinute } of times) {
    const span = `${formatMinute(startMinute)} to ${formatMinute(endMinute)}`;
    lines.set(span, [...(lines.get(span) ?? []), weekday]);
  }
  return [...lines].map(([span, days]) => `${days.map((day) => DAY_NAMES[day]?.slice(0, 3)).join(", ")} ${span}`);
}

/** The student's card, which fills up while they type: the courses, their times, and what is due. */
export function LibraryCard({ courses, deadline, today, onDeleted, foot, children }: {
  courses: AddedCourse[];
  deadline: AddedDeadline | null;
  today: string;
  onDeleted: (id: string) => void;
  /** The blank foot of the card, for the last mark. `undefined` leaves it out. */
  foot?: ReactNode;
  children: ReactNode;
}) {
  const list = useRef<HTMLUListElement>(null);
  const remove = useAsyncButton();
  const [asking, setAsking] = useState(false);
  /** The course of the question. It stays while the dialog closes. */
  const [chosen, setChosen] = useState<AddedCourse | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);

  const drop = (course: AddedCourse) =>
    remove.run(async () => {
      setError(null);
      const answer = await api("DELETE", `/api/courses/${course.id}`);
      if (!answer.ok && answer.error.code !== "not_found") {
        setError(answer.error);
        return false;
      }
      setAsking(false);
      // The next course takes the place of the deleted one, and the focus. Each row has one button.
      const at = courses.findIndex(({ id }) => id === course.id);
      const buttons = list.current?.querySelectorAll<HTMLElement>("button") ?? [];
      focusInstead(buttons[at + 1] ?? buttons[at - 1] ?? document.getElementById("step-title"));
      onDeleted(course.id);
      return true;
    });

  const empty = courses.length === 0 && !deadline;
  const noon = (date: string) => zonedTimeToUtc(date, 720, "UTC");
  return (
    <div className={styles.cover} data-empty={empty ? "" : undefined}>
      <div className={`${styles.cloth} mat-cloth raise-m`} data-theme="dark" aria-hidden="true" />
      <div className={`${styles.record} mat-card raise-m`}>
        {empty ? null : (
          <ul ref={list} className={styles.rows}>
            {courses.map((course) => {
              const lines = timeLines(course.times);
              return (
                <RuledRow
                  key={course.id}
                  className={styles.row}
                  lead={<CoursePattern pattern={course.pattern} size="m" />}
                  title={course.name}
                  meta={lines.length > 0 ? lines.map((line) => <span key={line}>{line}</span>) : undefined}
                  trailing={
                    <IconButton
                      label={`Delete ${course.name}`}
                      // Only a name so far: it is typed again in a moment. With class times the student is asked first.
                      onClick={() => {
                        setError(null);
                        setChosen(course);
                        if (course.times.length > 0) setAsking(true);
                        else void drop(course);
                      }}
                    >
                      <Trash2 aria-hidden="true" />
                    </IconButton>
                  }
                />
              );
            })}
            {deadline ? (
              <RuledRow
                className={styles.row}
                lead={<DateCell date={deadline.date} />}
                title={deadline.title}
                meta={`${relativeDayLabel(noon(deadline.date), noon(today), "UTC")}, ${deadline.time}`}
              />
            ) : null}
          </ul>
        )}
        {asking ? null : <FormError error={error} />}
        {foot === undefined ? null : (
          <div className={styles.foot} aria-hidden="true">
            {foot}
          </div>
        )}
      </div>
      {children}
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        title={`Delete ${chosen?.name ?? ""}?`}
        size="s"
        footer={
          <>
            <Button data-autofocus onClick={() => setAsking(false)}>
              Keep it
            </Button>
            <Button variant="danger" state={remove.state} onClick={() => chosen && void drop(chosen)}>
              Delete course
            </Button>
          </>
        }
      >
        <p>
          This deletes its grades, class times and attendance. Its deadlines stay in your calendar, without a course. You cannot
          undo this.
        </p>
        <FormError error={error} />
      </Dialog>
    </div>
  );
}
