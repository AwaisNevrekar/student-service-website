"use client";

import { Select } from "@/components/ui/Field";
import { useCourses } from "@/lib/client/courses";

export type CourseSelectProps = {
  value: string;
  onChange: (courseId: string) => void;
  error?: string;
  /** A score needs a course; everything else may go without. */
  optional?: boolean;
  /** The saved course of the record. An archived one is not in the list, but it must not be lost. */
  saved?: { id: string; name: string; code: string } | null;
};

const nameOf = ({ name, code }: { name: string; code: string }): string => (code ? `${code}, ${name}` : name);

export function CourseSelect({ value, onChange, error, optional = false, saved }: CourseSelectProps) {
  const { courses, error: failure, reload } = useCourses();
  const list = (courses ?? []).map(({ course }) => course);
  const other = saved && !list.some(({ id }) => id === saved.id) ? saved : null;
  return (
    <Select
      label="Course"
      optional={optional}
      value={value}
      error={error}
      aria-busy={courses === null && !failure}
      hint={
        failure && courses === null ? (
          <>
            We could not load your courses.{" "}
            <button type="button" className="link" onClick={reload}>
              Try again
            </button>
          </>
        ) : undefined
      }
      onChange={(event) => onChange(event.target.value)}
    >
      {optional ? <option value="">No course</option> : <option value="">Choose a course</option>}
      {other ? <option value={other.id}>{nameOf(other)}</option> : null}
      {list.map((course) => (
        <option key={course.id} value={course.id}>
          {nameOf(course)}
        </option>
      ))}
      {/* Until the list is here, the page's own course has no name yet. It must not read "No course". */}
      {value !== "" && value !== other?.id && !list.some(({ id }) => id === value) ? <option value={value}>This course</option> : null}
    </Select>
  );
}
