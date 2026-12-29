"use client";

import { CircleDashed, Search } from "lucide-react";
import { useId, useState } from "react";
import { Pop } from "@/components/motion/Pop";
import { Card } from "@/components/ui/Card";
import { CoursePattern } from "@/components/ui/CoursePattern";
import { cx } from "@/components/ui/cx";
import { TextInput } from "@/components/ui/Field";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { StatusTag } from "@/components/ui/Status";
import type { CourseOverview } from "@/lib/data/courses";
import type { GradeSummary } from "@/lib/logic/grades";
import { attendanceSentence } from "@/lib/schemas/attendance";
import styles from "./courses.module.css";
import { AttendanceTag } from "./statuses";
import { NO_GRADE, oneDecimal } from "./words";

type Overview = Pick<CourseOverview, "course" | "grade" | "attendance">;

/** With more than this, the page gets a field that finds a course, and smaller gaps. */
const MANY = 12;

const folded = (text: string): string => text.toLocaleLowerCase("en").normalize("NFKD").replace(/\p{M}/gu, "");

/** The student's courses, as cards in a drawer. */
export function CourseCards({ courses }: { courses: readonly Overview[] }) {
  const [query, setQuery] = useState("");
  const many = courses.length > MANY;
  const words = many ? folded(query).split(/\s+/).filter(Boolean) : [];
  const shown = courses.filter(({ course }) => {
    const text = folded(`${course.name} ${course.code}`);
    return words.every((word) => text.includes(word));
  });

  return (
    <>
      {many ? (
        <div role="search" className={styles.find}>
          <TextInput
            type="search"
            label="Find a course"
            autoComplete="off"
            before={<Search aria-hidden="true" />}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            hint={
              <span role="status">{shown.length === 0 ? `Nothing found for "${query.trim()}".` : ""}</span>
            }
          />
        </div>
      ) : null}
      <Pop as="ul" group className={cx(styles.grid, many && styles.many)}>
        {shown.map((overview) => (
          <li key={overview.course.id} className={styles.place}>
            <CourseCard {...overview} />
          </li>
        ))}
      </Pop>
      {courses.length === 1 ? <p className={styles.sparse}>Add your other courses to see them together.</p> : null}
    </>
  );
}

function CourseCard({ course, grade, attendance }: Overview) {
  const id = useId();
  return (
    <Card
      href={`/courses/${course.id}`}
      pad="none"
      notch={course.pattern}
      className={styles.course}
      aria-labelledby={course.code ? `${id}-code ${id}-name` : `${id}-name`}
      aria-describedby={`${id}-grade ${id}-attendance`}
    >
      <span className={styles.spine}>
        <CoursePattern pattern={course.pattern} size="fill" />
      </span>
      <div className={styles.name}>
        {course.code ? (
          <p id={`${id}-code`} className={styles.code}>
            {course.code}
          </p>
        ) : null}
        <h2 id={`${id}-name`} data-long={course.name.length > 44 ? "" : undefined}>
          {course.name}
        </h2>
      </div>
      <div id={`${id}-grade`} className={styles.grade}>
        <Grade grade={grade} />
      </div>
      <div id={`${id}-attendance`} className={styles.foot}>
        <AttendanceTag status={attendance.status} />
        <p>{attendanceSentence(attendance)}</p>
      </div>
    </Card>
  );
}

/** The current grade in the words of docs/ux/COPY.md 7.1. */
export function Grade({ grade }: { grade: GradeSummary }) {
  if (grade.state === "graded") {
    return (
      <>
        <p className="label">Current grade</p>
        <p className={styles.number}>
          <RollingNumber value={Number(oneDecimal(grade.current))} decimals={1} suffix="%" />
        </p>
      </>
    );
  }
  return (
    <>
      <p className="label">Current grade</p>
      <StatusTag tone="quiet" icon={<CircleDashed />}>
        {NO_GRADE[grade.state]}
      </StatusTag>
    </>
  );
}
