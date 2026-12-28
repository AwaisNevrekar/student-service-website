"use client";

import { RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Disclosure } from "@/components/ui/Disclosure";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { ErrorState } from "@/components/ui/States";
import type { AttendanceRecord } from "@/lib/data/attendance";
import type { CourseDetail } from "@/lib/data/courses";
import type { AttendanceSummary } from "@/lib/logic/attendance";
import { attendanceSentence } from "@/lib/schemas/attendance";
import styles from "./attendance.module.css";
import { AttendanceSteps } from "./AttendanceSteps";
import { ClassTotalForm } from "./ClassTotalForm";
import { MarkedClasses } from "./MarkedClasses";
import { openWith } from "./panelStart";
import { AttendanceTag } from "./statuses";
import { Hole, TermStrip } from "./TermStrip";
import type { TermClasses } from "./timetable";

export type AttendanceTabProps = {
  detail: CourseDetail;
  /** Null when they could not be read. */
  records: AttendanceRecord[] | null;
  today: string;
  term: TermClasses | null;
};

export function AttendanceTab({ detail, records, today, term }: AttendanceTabProps) {
  const { course, attendance, meetings } = detail;
  const router = useRouter();
  const unset = attendance.status === "no_plan";
  return (
    <div className={styles.attendance}>
      <div>
        {unset ? (
          <ClassTotalForm course={course} attendance={attendance} term={term} today={today} />
        ) : (
          <Answer attendance={attendance} />
        )}
      </div>
      {records ? (
        <MarkedClasses course={course} records={records} meetings={meetings} today={today} main={!unset} />
      ) : (
        <Card raise="m" pad="none">
          <ErrorState
            title="We could not load your attendance."
            actions={
              <Button iconStart={<RotateCw />} onClick={() => router.refresh()}>
                Try again
              </Button>
            }
          >
            <p>Check your connection and try again.</p>
          </ErrorState>
        </Card>
      )}
    </div>
  );
}

function Answer({ attendance }: { attendance: AttendanceSummary }) {
  const { attended, missed, classesLeft, held, plannedClasses, planExceeded, status } = attendance;
  return (
    <Card as="section" raise="l" pad="none" stack aria-labelledby="attendance-answer" className={styles.answer}>
      <div className={styles.answerText}>
        <AttendanceTag status={status} />
        <Sentence text={attendanceSentence(attendance)} />
      </div>
      {planExceeded ? (
        <div className={`${styles.exceeded} mat-sunken`}>
          <p>
            You marked {held} classes, but the total says {plannedClasses}. We count {held}. Change the total if the term is longer.
          </p>
          <Button size="s" onClick={() => openWith({ edit: "course" }, { startAt: "plannedClasses" })}>
            Change the total
          </Button>
        </div>
      ) : null}
      <TermStrip attendance={attendance} />
      <dl className={styles.counts}>
        <div>
          <dt>
            <Hole look="attended" />
            Attended
          </dt>
          <dd>
            <RollingNumber value={attended} />
          </dd>
        </div>
        <div>
          <dt>
            <Hole look="missed" />
            Missed
          </dt>
          <dd>
            <RollingNumber value={missed} />
          </dd>
        </div>
        <div>
          <dt>
            <Hole look="left" />
            Classes left
          </dt>
          <dd>
            <RollingNumber value={classesLeft} />
          </dd>
        </div>
      </dl>
      <div className={styles.how}>
        <Disclosure summary="How we work it out" defaultOpen>
          <AttendanceSteps attendance={attendance} />
        </Disclosure>
      </div>
    </Card>
  );
}

/** The sentence, set large. The number of classes that can still be missed is the largest thing on the page. */
function Sentence({ text }: { text: string }) {
  const [, before, number, after] = /^(You can miss (?:only )?)(\d+)( more .*)$/.exec(text) ?? [];
  if (number !== undefined) {
    return (
      <h2 id="attendance-answer" className={styles.sentence}>
        {before}
        <span className={styles.big}>
          <RollingNumber value={Number(number)} />
        </span>
        {after}
      </h2>
    );
  }
  const end = text.indexOf(". ") + 1;
  return (
    <>
      <h2 id="attendance-answer" className={styles.sentence}>
        {end > 0 ? text.slice(0, end) : text}
      </h2>
      {end > 0 ? <p className={styles.rest}>{text.slice(end + 1)}</p> : null}
    </>
  );
}
