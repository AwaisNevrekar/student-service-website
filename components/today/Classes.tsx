import { CalendarCheck2, CircleCheck, ClockAlert } from "lucide-react";
import type { ReactNode } from "react";
import { MarkClass } from "@/components/attendance/MarkClass";
import { isPastDue } from "@/components/event/state";
import { KIND_ICONS } from "@/components/forms/kinds";
import { Button } from "@/components/ui/Button";
import { StatusTag } from "@/components/ui/Status";
import type { Course } from "@/lib/data/courses";
import type { ListedEvent, ClassOccurrence, Today } from "@/lib/data/events";
import { addDays, formatDate, formatTime, localDate } from "@/lib/logic";
import { EVENT_WORDS } from "@/lib/schemas/events";
import { CourseTag, Row } from "./Row";
import { Section, type SectionProps } from "./Section";
import { SectionError } from "./SectionError";
import styles from "./today.module.css";

/** Today by the clock: the weekly classes, with a mark each, and everything else that happens or is due today. */
export async function Classes({ day, timezone }: SectionProps) {
  const [today, list] = await Promise.all([day.today, day.courses]);
  if (!today || !list) {
    return (
      <Section id="classes" title="Classes and events">
        <SectionError thing="classes" />
      </Section>
    );
  }
  const total = today.classes.length + today.events.length;
  if (total === 0 && (await day.empty)) return null;

  const courseOf = new Map(list.map(({ course }) => [course.id, course]));
  const now = new Date();
  const due = today.classes.find(({ startsAt, attendance }) => !attendance && new Date(startsAt) <= now);

  const rows: { at: number; row: ReactNode }[] = [
    ...today.classes.map((one) => ({
      at: Date.parse(one.startsAt),
      row: <ClassRow key={one.meetingId} one={one} course={courseOf.get(one.courseId)} accent={one === due} timezone={timezone} />,
    })),
    ...today.events.map((event) => ({
      at: event.allDay ? 0 : Date.parse(event.startsAt), // all day comes first
      row: <EventRow key={event.id} event={event} date={today.date} now={now} timezone={timezone} />,
    })),
  ].sort((a, b) => a.at - b.at);

  return (
    <Section id="classes" title="Classes and events">
      {today.classes.length === 0 ? <NoClasses today={today} courseOf={courseOf} timezone={timezone} /> : null}
      {total > 0 ? <ul className={styles.rows}>{rows.map(({ row }) => row)}</ul> : null}
      {today.eventsTotal > today.events.length ? (
        <div className={styles.foot}>
          <p>{`${today.eventsTotal - today.events.length} more today.`}</p>
          <Button size="s" variant="ghost" href={`/calendar?view=agenda&date=${today.date}`}>
            See them all
          </Button>
        </div>
      ) : null}
      {today.unmarkedClasses > 0 ? (
        <div className={styles.foot}>
          <p>
            {today.unmarkedClasses === 1
              ? "1 class from the last 7 days is not marked."
              : `${today.unmarkedClasses} classes from the last 7 days are not marked.`}
          </p>
          <Button size="s" variant="ghost" href={`/calendar?view=agenda&date=${addDays(today.date, -7)}`}>
            Mark them
          </Button>
        </div>
      ) : null}
    </Section>
  );
}

type CourseMap = ReadonlyMap<string, Course>;

function ClassRow({ one, course, accent, timezone }: { one: ClassOccurrence; course?: Course; accent: boolean; timezone: string }) {
  if (!course) return null; // archived a moment ago
  const from = formatTime(new Date(one.startsAt), timezone);
  return (
    <Row
      lead={<Clock from={from} to={formatTime(new Date(one.endsAt), timezone)} />}
      title={course.name}
      meta={
        <>
          {course.code ? <CourseTag course={course} /> : null}
          {one.location ? <span>{one.location}</span> : null}
        </>
      }
      href={`/courses/${course.id}`}
      trailing={
        <MarkClass
          courseId={course.id}
          meetingId={one.meetingId}
          heldOn={one.heldOn}
          record={one.attendance}
          courseName={course.name}
          time={from}
          accent={accent}
        />
      }
    />
  );
}

function EventRow({ event, date, now, timezone }: { event: ListedEvent; date: string; now: Date; timezone: string }) {
  const Icon = KIND_ICONS[event.type];
  const done = event.completedAt !== null;
  return (
    <Row
      eventId={event.id}
      done={done}
      lead={<EventClock event={event} date={date} timezone={timezone} />}
      title={event.title}
      meta={
        <>
          {done ? (
            <StatusTag tone="quiet" icon={<CircleCheck />} className={styles.tag}>
              Done
            </StatusTag>
          ) : isPastDue(event, now, timezone) ? (
            <StatusTag tone="strong" icon={<ClockAlert />} className={styles.tag}>
              Past due
            </StatusTag>
          ) : null}
          <span className={styles.kind}>
            <Icon aria-hidden="true" />
            {EVENT_WORDS[event.type]}
          </span>
          {event.course ? <CourseTag course={event.course} /> : null}
          {event.location ? <span>{event.location}</span> : null}
        </>
      }
      trailing={
        event.type === "class" && event.course ? (
          <Button size="s" iconStart={<CalendarCheck2 />} href={`/courses/${event.course.id}?tab=attendance&add=attendance`}>
            Mark attendance
          </Button>
        ) : undefined
      }
    />
  );
}

/** Something that runs over several days only shows the end that is today. */
function EventClock({ event, date, timezone }: { event: ListedEvent; date: string; timezone: string }) {
  const start = new Date(event.startsAt);
  const end = event.endsAt ? new Date(event.endsAt) : null;
  const from = localDate(start, timezone) === date ? formatTime(start, timezone) : undefined;
  const to = end && localDate(end, timezone) === date ? formatTime(end, timezone) : undefined;
  return event.allDay || (!from && !to) ? <span className={styles.allDay}>All day</span> : <Clock from={from} to={to} />;
}

function Clock({ from, to }: { from?: string; to?: string }) {
  return (
    <span className={styles.clock}>
      {from ? <time className={styles.from}>{from}</time> : null}
      {to ? (
        <span>
          to <time>{to}</time>
        </span>
      ) : null}
    </span>
  );
}

function NoClasses({ today, courseOf, timezone }: { today: Today; courseOf: CourseMap; timezone: string }) {
  const [first] = courseOf.keys();
  if (first && !today.hasClassTimes) {
    return (
      <div className={styles.nothing}>
        <p>Add your class times to mark attendance here.</p>
        <Button size="s" href={`/courses/${first}?tab=timetable&add=meeting`}>
          Add class times
        </Button>
      </div>
    );
  }
  const next = today.nextClass;
  const name = next && courseOf.get(next.courseId)?.name;
  return (
    <div className={styles.nothing}>
      <p>
        <strong>No classes today.</strong>{" "}
        {next && name
          ? `Next class: ${name}, ${formatDate(next.heldOn, today.date)}, ${formatTime(new Date(next.startsAt), timezone)}.`
          : null}
      </p>
    </div>
  );
}
