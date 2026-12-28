"use client";

import { ArrowRight, Clock, FileQuestion, MapPin } from "lucide-react";
import { useState } from "react";
import { MarkClass } from "@/components/attendance/MarkClass";
import { Button } from "@/components/ui/Button";
import { CoursePattern } from "@/components/ui/CoursePattern";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState, Loading, Skeleton } from "@/components/ui/States";
import { closePanel } from "@/lib/client/panel";
import { formatDate } from "@/lib/logic";
import styles from "./class.module.css";
import { timeWords, type Item } from "./items";

export type ClassPanelProps = {
  open: boolean;
  /** The class of the address, or the last one after closing. Null while the days are on their way, or when there is no such class. */
  item: Item | null;
  waiting: boolean;
  today: string;
  /** "Today", "in 3 days". */
  when: string;
};

/** One class of the timetable on one day: the card of the course, struck for that day. */
export function ClassPanel({ open, item, waiting, today, when }: ClassPanelProps) {
  // What it shows while it closes is the last thing it showed. News of the same class still comes in: after a mark,
  // the button to undo it asks what is saved now.
  const [kept, setKept] = useState<Pick<ClassPanelProps, "item" | "waiting" | "when"> | null>(null);
  if ((open || (kept && item)) && (kept?.item !== item || kept.waiting !== waiting || kept.when !== when)) setKept({ item, waiting, when });
  if (!kept) return null; // never opened
  const { lesson, course, title } = kept.item ?? {};

  if (!kept.item || !lesson) {
    return (
      <Dialog open={open} onClose={closePanel} title="Class" size="s">
        {kept.waiting ? (
          <Loading label="Loading">
            <Skeleton className="w-3/5 text-l" />
            <Skeleton className="w-2/5" />
            <Skeleton shape="block" className="mt-5 h-11 w-full" />
          </Loading>
        ) : (
          <EmptyState title="We could not find this." level={3} icon={<FileQuestion />} actions={<Button onClick={closePanel}>Close</Button>}>
            <p>It may have been deleted.</p>
          </EmptyState>
        )}
      </Dialog>
    );
  }
  const { courseId, meetingId, heldOn, attendance } = lesson;
  return (
    <Dialog
      open={open}
      onClose={closePanel}
      title={title ?? "Class"}
      size="s"
      footer={
        <Button href={`/courses/${courseId}`} iconEnd={<ArrowRight />}>
          Open course
        </Button>
      }
    >
      <div className={styles.panel}>
        <div className={styles.band}>
          <CoursePattern pattern={course?.pattern ?? 0} size="fill" />
          {course?.code ? <span className={styles.code}>{course.code}</span> : null}
        </div>
        <p className={styles.day}>
          <span>{formatDate(heldOn, today)}</span>
          <span className={styles.when}>{kept.when}</span>
        </p>
        <ul className={styles.facts}>
          <li>
            <Clock aria-hidden="true" />
            {timeWords(kept.item)}
          </li>
          {lesson.location ? (
            <li>
              <MapPin aria-hidden="true" />
              {lesson.location}
            </li>
          ) : null}
        </ul>
        {heldOn <= today ? (
          <div className={styles.marks}>
            <MarkClass
              key={`${meetingId}.${heldOn}`}
              courseId={courseId}
              meetingId={meetingId}
              heldOn={heldOn}
              record={attendance}
              courseName={title ?? ""}
              time={kept.item.start ?? undefined}
            />
          </div>
        ) : (
          <p className={styles.later}>You can mark this class from {formatDate(heldOn, today)}.</p>
        )}
      </div>
    </Dialog>
  );
}
