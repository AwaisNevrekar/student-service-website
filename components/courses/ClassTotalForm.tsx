"use client";

import { useState, type FormEvent } from "react";
import { checkWith, toNumber, toText, useAfterSave, useSave } from "@/components/forms/form";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextInput } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { toast } from "@/components/ui/Toast";
import { api } from "@/lib/client/api";
import { forgetCourses } from "@/lib/client/courses";
import type { Course, CourseDetail } from "@/lib/data/courses";
import { formatDate } from "@/lib/logic";
import type { AttendanceSummary } from "@/lib/logic/attendance";
import { coursePatch } from "@/lib/schemas/courses";
import styles from "./attendance.module.css";
import type { TermClasses } from "./timetable";
import { counted, oneDecimal } from "./words";

/** Asks for the one number that is missing. Without it nobody can say how many classes may be missed. */
export function ClassTotalForm({ course, attendance, term, today }: {
  course: Course;
  attendance: AttendanceSummary;
  term: TermClasses | null;
  today: string;
}) {
  const start = toText(course.minAttendance);
  const [total, setTotal] = useState("");
  const [minimum, setMinimum] = useState(start);
  const afterSave = useAfterSave();
  const { attended, held, rateNow } = attendance;

  const control = useSave({
    check: () =>
      checkWith(coursePatch, { plannedClasses: toNumber(total) ?? Number.NaN, minAttendance: toNumber(minimum) ?? Number.NaN }),
    send: (body) => api<CourseDetail>("PATCH", `/api/courses/${course.id}`, body, { stay: true }),
    dirty: total !== "" || minimum !== start,
    onSaved: () => {
      forgetCourses();
      toast({ title: "Changes saved." });
      afterSave();
    },
  });
  const { errors, failure, states } = control;

  return (
    <Card as="section" raise="l" pad="l" stack aria-labelledby="class-total">
      <div className={styles.total}>
        <h2 id="class-total">How many classes are in the whole term?</h2>
        <p>With this number we can tell you how many you can miss.</p>
        {held > 0 ? (
          <p className={styles.soFar}>
            So far you attended {attended} of {counted(held, "class", "classes")} ({oneDecimal(rateNow ?? 0)}%).
          </p>
        ) : null}
        {term ? (
          <div className={`${styles.suggestion} mat-sunken`}>
            <p>
              Your timetable has {counted(term.count, "class", "classes")} from {formatDate(term.from, today)} to {formatDate(term.to, today)}.
            </p>
            <Button
              size="s"
              onClick={() => {
                setTotal(String(term.count));
                control.touched(["plannedClasses"]);
              }}
            >
              Use {term.count}
            </Button>
          </div>
        ) : null}
        <form
          id={control.id}
          noValidate
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            control.save(false);
          }}
        >
          <div className={styles.totalFields}>
            <TextInput
              label="Classes in the whole term"
              inputMode="numeric"
              autoComplete="off"
              hint={term ? "Change it if your course outline says something else." : "Count every class, also the ones that already happened. Your course outline may say."}
              value={total}
              error={errors.plannedClasses}
              onChange={(event) => {
                setTotal(event.target.value);
                control.touched(["plannedClasses"]);
              }}
            />
            <TextInput
              label="Minimum attendance (%)"
              inputMode="decimal"
              autoComplete="off"
              after="%"
              hint="Check the rule of your university."
              value={minimum}
              error={errors.minAttendance}
              onChange={(event) => {
                setMinimum(event.target.value);
                control.touched(["minAttendance"]);
              }}
            />
          </div>
          <FormError error={failure} />
          <Button type="submit" variant="accent" state={states.once}>
            Save
          </Button>
        </form>
      </div>
    </Card>
  );
}
