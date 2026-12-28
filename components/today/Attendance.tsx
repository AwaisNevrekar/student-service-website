import { CircleX, OctagonAlert, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StatusTag } from "@/components/ui/Status";
import { ATTENDANCE_WORDS, attendanceSentence } from "@/lib/schemas/attendance";
import { Row } from "./Row";
import { Section, type SectionProps } from "./Section";
import { SectionError } from "./SectionError";
import styles from "./today.module.css";

/** Worst first. */
const WARNINGS = [
  { status: "below", Icon: CircleX },
  { status: "at_limit", Icon: OctagonAlert },
  { status: "close", Icon: TriangleAlert },
] as const;

export async function Attendance({ day }: Pick<SectionProps, "day">) {
  const list = await day.courses;
  if (list?.length === 0) return null;
  if (!list) {
    return (
      <Section id="attendance" title="Attendance warnings">
        <SectionError thing="attendance" />
      </Section>
    );
  }
  const warnings = WARNINGS.flatMap(({ status, Icon }) =>
    list.filter(({ attendance }) => attendance.status === status).map((one) => ({ ...one, Icon })),
  );
  const unplanned = list.find(({ attendance }) => attendance.status === "no_plan")?.course;
  return (
    <Section id="attendance" title="Attendance warnings">
      {warnings.length > 0 ? (
        <ul className={styles.rows}>
          {warnings.map(({ course, attendance, Icon }) => (
            <Row
              key={course.id}
              href={`/courses/${course.id}?tab=attendance`}
              title={course.name}
              trailing={
                <StatusTag tone="strong" icon={<Icon />} className={styles.tag}>
                  {ATTENDANCE_WORDS[attendance.status]}
                </StatusTag>
              }
            >
              <p className={styles.sentence}>{attendanceSentence(attendance)}</p>
            </Row>
          ))}
        </ul>
      ) : (
        <div className={styles.nothing}>
          {unplanned ? (
            <>
              <p>Add the number of classes in the term to see how many you can miss.</p>
              <Button size="s" href={`/courses/${unplanned.id}?tab=attendance`}>
                {`Add it for ${unplanned.name}`}
              </Button>
            </>
          ) : (
            <p>Attendance is fine in every course.</p>
          )}
        </div>
      )}
    </Section>
  );
}
