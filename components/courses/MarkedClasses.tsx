"use client";

import { Check, Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import { prefersReducedMotion } from "@/components/motion/media";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Disclosure } from "@/components/ui/Disclosure";
import { DateCell, RuledRow } from "@/components/ui/RuledRow";
import { StatusTag } from "@/components/ui/Status";
import { BRAND } from "@/lib/brand";
import { openPanel } from "@/lib/client/panel";
import type { AttendanceRecord } from "@/lib/data/attendance";
import type { Course, Meeting } from "@/lib/data/courses";
import { formatDate, formatMinute, weekdayOf } from "@/lib/logic";
import styles from "./attendance.module.css";
import { openWith } from "./panelStart";
import { useMark } from "./useMark";
import { counted, DAY_NAMES } from "./words";

/** More than this and the list is folded by month. */
const MANY = 20;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthName = (month: string): string => `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;

/** The date slip: every class that was marked, newest first. */
export function MarkedClasses({ course, records, meetings, today, main }: {
  course: Course;
  records: readonly AttendanceRecord[];
  meetings: readonly Meeting[];
  today: string;
  /** `Mark a class` is the main button of the page. */
  main: boolean;
}) {
  const { remove } = useMark(course.id);
  const heading = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLDivElement>(null);
  /** Removed already for the student, while the server still works on it. */
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const shown = records.filter(({ id }) => !gone.has(id));

  const drop = async (record: AttendanceRecord) => {
    const row = list.current?.querySelector<HTMLElement>(`[data-record="${record.id}"]`)?.closest<HTMLElement>("li");
    const rows = [...(list.current?.querySelectorAll<HTMLElement>("[data-record]") ?? [])];
    const at = rows.findIndex((one) => one.dataset.record === record.id);
    const next = rows[at + 1] ?? rows[at - 1];
    if (row && !prefersReducedMotion()) {
      await row.animate([{ opacity: 1 }, { opacity: 0, transform: "translateX(-32px)" }], { duration: 170, easing: "ease-out" }).finished;
    }
    setGone((old) => new Set(old).add(record.id));
    (next?.querySelector("button") ?? heading.current)?.focus({ preventScroll: true });
    if (!(await remove(record))) setGone((old) => new Set([...old].filter((id) => id !== record.id)));
  };

  const rowsOf = (some: readonly AttendanceRecord[]) => <Rows records={some} meetings={meetings} today={today} onDelete={drop} />;

  const months = [...new Set(shown.map(({ heldOn }) => heldOn.slice(0, 7)))];
  const before = course.attendedBefore + course.missedBefore > 0;
  return (
    <Card as="section" raise="m" pad="none" aria-labelledby="marked-title">
      <header className={styles.markedHead}>
        <h2 id="marked-title" ref={heading} tabIndex={-1}>
          Classes you marked
        </h2>
        <Button variant={main ? "accent" : "secondary"} iconStart={<Plus />} onClick={() => openPanel({ add: "attendance" })}>
          Mark a class
        </Button>
      </header>
      <div ref={list}>
        {shown.length === 0 ? (
          <div className={styles.none}>
            <h3>No classes marked yet.</h3>
            <p>Mark today&apos;s classes on Today, or add an earlier one here.</p>
          </div>
        ) : shown.length > MANY ? (
          months.map((month, i) => {
            const some = shown.filter(({ heldOn }) => heldOn.startsWith(month));
            return (
              <Disclosure
                key={month}
                defaultOpen={i === 0}
                className={styles.month}
                summary={
                  <span className={styles.monthName}>
                    {monthName(month)}
                    <span>{counted(some.length, "class", "classes")}</span>
                  </span>
                }
              >
                {rowsOf(some)}
              </Disclosure>
            );
          })
        ) : (
          rowsOf(shown)
        )}
      </div>
      <div className={styles.earlier}>
        {before ? (
          <>
            <p>
              Classes before you started using {BRAND}: {course.attendedBefore} attended, {course.missedBefore} missed.
            </p>
            <Button size="s" variant="ghost" onClick={() => openWith({ edit: "course" }, { startAt: "attendedBefore" })}>
              Change
            </Button>
          </>
        ) : (
          <button type="button" className="link" onClick={() => openWith({ edit: "course" }, { startAt: "attendedBefore" })}>
            Add classes from before you used {BRAND}
          </button>
        )}
      </div>
    </Card>
  );
}

function Rows({ records, meetings, today, onDelete }: {
  records: readonly AttendanceRecord[];
  meetings: readonly Meeting[];
  today: string;
  onDelete: (record: AttendanceRecord) => Promise<void>;
}) {
  return (
    <ul className={styles.rows}>
      {records.map((record) => (
        <Row
          key={record.id}
          record={record}
          meeting={meetings.find(({ id }) => id === record.meetingId)}
          today={today}
          onDelete={() => void onDelete(record)}
        />
      ))}
    </ul>
  );
}

function Row({ record, meeting, today, onDelete }: {
  record: AttendanceRecord;
  meeting: Meeting | undefined;
  today: string;
  onDelete: () => void;
}) {
  const { id, heldOn, status, note } = record;
  // With the time, because a course can have two classes on one day.
  const which = [formatDate(heldOn, today), meeting && formatMinute(meeting.startMinute)].filter(Boolean).join(", ");
  const attended = status === "attended";
  return (
    <RuledRow
      lead={<DateCell date={heldOn} />}
      title={
        <div className={styles.mark} data-record={id}>
          <StatusTag tone={attended ? "normal" : "strong"} icon={attended ? <Check /> : <X />}>
            {attended ? "Attended" : "Missed"}
          </StatusTag>
          <p className={styles.when}>
            {DAY_NAMES[weekdayOf(heldOn)]}
            {heldOn.slice(0, 4) === today.slice(0, 4) ? "" : ` ${heldOn.slice(0, 4)}`}
            {meeting ? `, ${formatMinute(meeting.startMinute)} to ${formatMinute(meeting.endMinute)}` : ""}
            {note ? <span>{note}</span> : null}
          </p>
          <div className={styles.rowButtons}>
            <Button size="s" variant="ghost" aria-label={`Change, ${which}`} onClick={() => openPanel({ edit: "attendance", id })}>
              Change
            </Button>
            <Button size="s" variant="ghost" aria-label={`Delete, ${which}`} onClick={onDelete}>
              Delete
            </Button>
          </div>
        </div>
      }
    />
  );
}
