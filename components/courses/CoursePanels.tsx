"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CourseForm } from "@/components/forms/CourseForm";
import { FormSheet } from "@/components/forms/FormSheet";
import { ScoreForm } from "@/components/forms/ScoreForm";
import { Button } from "@/components/ui/Button";
import { useAddress } from "@/lib/client/address";
import { closePanel } from "@/lib/client/panel";
import type { AttendanceRecord } from "@/lib/data/attendance";
import type { Course, CourseDetail } from "@/lib/data/courses";
import { AttendanceForm } from "./AttendanceForm";
import { ComponentForm } from "./ComponentForm";
import { MeetingForm } from "./MeetingForm";
import styles from "./panels.module.css";
import { forgetStart, readStart } from "./panelStart";

/** The sheets of one course, by address: `?add=component|meeting|attendance` and `?edit=…&id=…`. Add a score belongs to the shell. */
export function CoursePanels({ detail, records }: { detail: CourseDetail; records: readonly AttendanceRecord[] }) {
  const params = useAddress();
  const panel = panelOf(params.get("add"), params.get("edit"), params.get("id"), detail, records);
  return (
    <FormSheet open={panel !== null} onClose={closePanel} title={panel?.[0] ?? ""}>
      {panel?.[1]}
    </FormSheet>
  );
}

function panelOf(
  add: string | null,
  edit: string | null,
  id: string | null,
  { course, components, meetings }: CourseDetail,
  records: readonly AttendanceRecord[],
): [title: string, form: ReactNode] | null {
  const shared = { courseId: course.id, onDone: closePanel };
  if (add === "component") return ["Add a part", <ComponentForm key="add" {...shared} parts={components} />];
  if (add === "meeting") return ["Add class times", <MeetingForm key="add" {...shared} />];
  if (add === "attendance") return ["Mark a class", <AttendanceForm key="add" {...shared} records={records} meetings={meetings} />];

  switch (edit) {
    case "course":
      return ["Edit course", <EditCourse key="course" course={course} />];
    case "component": {
      const part = components.find((one) => one.id === id);
      return ["Edit part", part ? <ComponentForm key={id} {...shared} part={part} parts={components} /> : <Gone />];
    }
    case "score": {
      const score = components.flatMap(({ scores }) => scores).find((one) => one.id === id);
      return ["Edit score", score ? <ScoreForm key={id} {...shared} score={score} /> : <Gone />];
    }
    case "meeting": {
      const meeting = meetings.find((one) => one.id === id);
      return ["Edit class time", meeting ? <MeetingForm key={id} {...shared} meeting={meeting} /> : <Gone />];
    }
    case "attendance": {
      const record = records.find((one) => one.id === id);
      return ["Change attendance", record ? <AttendanceForm key={id} {...shared} record={record} records={records} meetings={meetings} /> : <Gone />];
    }
    default:
      return null;
  }
}

/** Remembers which field to start in: the page may be read again while the form is open. */
function EditCourse({ course }: { course: Course }) {
  const [startAt] = useState(() => readStart().startAt);
  useEffect(forgetStart, []);
  return <CourseForm course={course} startAt={startAt} onDone={closePanel} />;
}

/** A link to something that was deleted, maybe in another tab. */
function Gone() {
  return (
    <div className={styles.gone}>
      <p>We could not find this. It may have been deleted.</p>
      <Button onClick={closePanel}>Close</Button>
    </div>
  );
}
