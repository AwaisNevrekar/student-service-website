import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { CalendarEvent, Today } from "@/lib/data/events";
import { formatTime, localDate, relativeDayLabel } from "@/lib/logic";
import { AddButton } from "./AddButton";
import { DeadlineRows, type Deadline } from "./DeadlineRows";
import { Section, type SectionProps } from "./Section";
import { SectionError } from "./SectionError";
import styles from "./today.module.css";

const LIMIT = 5;
/** Late work comes first, but it may not push out what is next. */
const ROOM_FOR_NEXT = 3;

/** The latest of what is late, then what comes next, five together. */
function choose({ overdue, upcoming }: Today): { late: CalendarEvent[]; next: CalendarEvent[] } {
  const late = overdue.items.slice(-(LIMIT - Math.min(ROOM_FOR_NEXT, upcoming.items.length)));
  return { late, next: upcoming.items.slice(0, LIMIT - late.length) };
}

export async function Deadlines({ day, timezone }: SectionProps) {
  const today = await day.today;
  if (!today) {
    return (
      <Section id="deadlines" title="Next deadlines">
        <SectionError thing="deadlines" />
      </Section>
    );
  }
  const total = today.overdue.total + today.upcoming.total;
  if (total === 0 && (await day.empty)) return null;

  const now = new Date();
  const { late, next } = choose(today);
  const toRow = (event: CalendarEvent, isLate: boolean): Deadline => {
    const start = new Date(event.startsAt);
    const relative = relativeDayLabel(start, now, timezone);
    return {
      id: event.id,
      title: event.title,
      type: event.type,
      startsAt: event.startsAt,
      date: localDate(start, timezone),
      when: event.allDay ? relative : `${relative}, ${formatTime(start, timezone)}`,
      course: event.course && { name: event.course.name, code: event.course.code, pattern: event.course.pattern },
      late: isLate,
    };
  };
  const items = [...late.map((event) => toRow(event, true)), ...next.map((event) => toRow(event, false))];
  return (
    <Section id="deadlines" title="Next deadlines">
      <DeadlineRows items={items} />
      {total === 0 ? (
        <div className={styles.nothing}>
          <p>Nothing due. Add your next assignment or exam.</p>
          <AddButton kind="assignment" size="s" />
        </div>
      ) : null}
      {total > items.length ? (
        <div className={styles.foot}>
          <Button size="s" variant="ghost" iconEnd={<ArrowRight />} href="/calendar?view=agenda">
            {`See all ${total} in Calendar`}
          </Button>
        </div>
      ) : null}
    </Section>
  );
}
