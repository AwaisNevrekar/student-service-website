import { ArrowRight, CircleDashed } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { CoursePattern } from "@/components/ui/CoursePattern";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { StatusTag } from "@/components/ui/Status";
import { Row } from "./Row";
import { Section, type SectionProps } from "./Section";
import { SectionError } from "./SectionError";
import styles from "./today.module.css";

const LIMIT = 12;

export async function Grades({ day }: Pick<SectionProps, "day">) {
  const list = await day.courses;
  if (list?.length === 0) return null;
  if (!list) {
    return (
      <Section id="grades" title="Grades">
        <SectionError thing="grades" />
      </Section>
    );
  }
  return (
    <Section id="grades" title="Grades">
      <ul className={styles.rows}>
        {list.slice(0, LIMIT).map(({ course, grade }) => {
          const current = grade.state === "graded" ? grade.current : null;
          return (
            <Row
              key={course.id}
              href={`/courses/${course.id}?tab=grades`}
              title={
                <span className={styles.named}>
                  <CoursePattern pattern={course.pattern} />
                  <span>{course.name}</span>
                </span>
              }
              trailing={
                current !== null ? <RollingNumber value={current} decimals={1} suffix="%" className={styles.grade} /> : undefined
              }
            >
              <div className={styles.scale}>
                {current !== null ? (
                  <Ruler value={current} target={course.targetGrade} />
                ) : (
                  <StatusTag tone="quiet" icon={<CircleDashed />} className={styles.unscored}>
                    {grade.state === "no_scores" ? "No scores yet" : "Not set up"}
                  </StatusTag>
                )}
                {course.targetGrade !== null ? <span>Target {course.targetGrade}%</span> : null}
              </div>
            </Row>
          );
        })}
      </ul>
      {list.length > LIMIT ? (
        <div className={styles.foot}>
          <Button size="s" variant="ghost" iconEnd={<ArrowRight />} href="/courses">
            See all courses
          </Button>
        </div>
      ) : null}
    </Section>
  );
}

/** The same numbers as a length: ink up to the grade, and a line across at the target. */
function Ruler({ value, target }: { value: number; target: number | null }) {
  const at = target === null ? null : Math.min(100, Math.max(0, target));
  return (
    <svg className={styles.ruler} viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
      <path className={styles.rail} d="M0 4H100" />
      <path className={styles.ink} d={`M0 4H${Math.min(100, value)}`} />
      {at !== null ? (
        <>
          <path className={styles.gap} d={`M${at} 0V8`} />
          <path className={styles.goal} d={`M${at} 0V8`} />
        </>
      ) : null}
    </svg>
  );
}
