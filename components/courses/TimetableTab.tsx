"use client";

import { ChevronRight, Copy, MapPin, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/States";
import { useAccount } from "@/lib/client/account";
import { openPanel } from "@/lib/client/panel";
import type { CourseDetail, Meeting } from "@/lib/data/courses";
import { formatDate, formatMinute } from "@/lib/logic";
import styles from "./timetable.module.css";
import { WeekPicture } from "./WeekPicture";
import { DAY_NAMES, joined, shortDay, weekFrom } from "./words";

export type OtherClass = Pick<Meeting, "id" | "weekday" | "startMinute" | "endMinute"> & { code: string };

export type TimetableTabProps = {
  detail: CourseDetail;
  today: string;
  /** Class time to the names of the courses at the same time. */
  clashes: Record<string, string[]>;
  others: OtherClass[];
};

/** "Thu 29 Oct to Fri 26 Feb 2027" */
function datesOf({ startsOn, endsOn }: Meeting, today: string): string {
  if (startsOn && endsOn) return `${formatDate(startsOn, today)} to ${formatDate(endsOn, today)}`;
  if (startsOn) return `From ${formatDate(startsOn, today)}`;
  return endsOn ? `Until ${formatDate(endsOn, today)}` : "";
}

export function TimetableTab({ detail, today, clashes, others }: TimetableTabProps) {
  const { weekStart } = useAccount();
  const { course, meetings } = detail;
  const week = weekFrom(weekStart);
  const add = (variant: "accent" | "secondary") => (
    <Button variant={variant} iconStart={<Plus />} onClick={() => openPanel({ add: "meeting" })}>
      Add class times
    </Button>
  );

  if (meetings.length === 0) {
    return (
      <Card raise="m" pad="none" stack>
        <EmptyState title="No class times yet." actions={add("accent")}>
          <p>Add them once. They show on Today and in your calendar every week.</p>
        </EmptyState>
      </Card>
    );
  }

  const sorted = meetings.toSorted(
    (a, b) => week.indexOf(a.weekday) - week.indexOf(b.weekday) || a.startMinute - b.startMinute,
  );
  return (
    <div className={styles.timetable}>
      <Card as="section" raise="m" pad="none" stack aria-labelledby="week-title">
        <header className={styles.head}>
          <h2 id="week-title">Every week</h2>
          {add("accent")}
        </header>
        <ul>
          {sorted.map((meeting) => {
            const dates = datesOf(meeting, today);
            const span = `${formatMinute(meeting.startMinute)} to ${formatMinute(meeting.endMinute)}`;
            return (
              <li key={meeting.id} className={styles.row}>
                <span className={styles.day} aria-hidden="true">
                  {shortDay(meeting.weekday)}
                </span>
                <div className={styles.body}>
                  <button
                    type="button"
                    className={styles.time}
                    aria-label={`${DAY_NAMES[meeting.weekday]}, ${span}`}
                    onClick={() => openPanel({ edit: "meeting", id: meeting.id })}
                  >
                    {span}
                  </button>
                  {meeting.location ? (
                    <p className={styles.place}>
                      <MapPin aria-hidden="true" />
                      {meeting.location}
                    </p>
                  ) : null}
                  {dates ? <p>{dates}</p> : null}
                  {clashes[meeting.id] ? (
                    <p className={styles.clash}>
                      <Copy aria-hidden="true" />
                      Same time as {joined(clashes[meeting.id] ?? [])}
                    </p>
                  ) : null}
                </div>
                <ChevronRight className={styles.go} aria-hidden="true" />
              </li>
            );
          })}
        </ul>
      </Card>
      <WeekPicture week={week} pattern={course.pattern} mine={meetings} others={others} />
    </div>
  );
}
