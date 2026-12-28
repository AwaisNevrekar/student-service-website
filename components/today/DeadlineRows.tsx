"use client";

import { ClockAlert } from "lucide-react";
import { useState } from "react";
import { DoneButton, useDoneMarks } from "@/components/event/DoneButton";
import { KIND_ICONS } from "@/components/forms/kinds";
import { DateCell } from "@/components/ui/RuledRow";
import { StatusTag } from "@/components/ui/Status";
import { EVENT_WORDS, type EventType } from "@/lib/schemas/events";
import { CourseTag, Row } from "./Row";
import styles from "./today.module.css";

export interface Deadline {
  id: string;
  title: string;
  type: EventType;
  /** ISO 8601, for the order. */
  startsAt: string;
  /** Local date, `YYYY-MM-DD`. */
  date: string;
  /** "Tomorrow, 23:59", in the account's time zone. */
  when: string;
  course: { name: string; code: string; pattern: number } | null;
  late: boolean;
}

const inOrder = (a: Deadline, b: Deadline) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id);

/**
 * The server leaves out what is done. A row that was marked here stays in its place, ruled through, until the
 * student leaves the page: nothing jumps under the finger, and the button that undoes it is still there. For the same
 * reason an older late one, which would now move up into the five above it, waits until then.
 */
export function DeadlineRows({ items }: { items: readonly Deadline[] }) {
  const marks = useDoneMarks();
  const [last, setLast] = useState(items);
  const [kept, setKept] = useState<readonly Deadline[]>([]);
  const [waiting, setWaiting] = useState<ReadonlySet<string>>(new Set());
  /** Its panel was opened, so it may have been changed or deleted there. */
  const [opened, setOpened] = useState<string | null>(null);

  if (items !== last) {
    const has = (list: readonly Deadline[], id: string) => list.some((one) => one.id === id);
    const stay = [...last, ...kept].filter(
      ({ id }, i, all) => marks.has(id) && id !== opened && all.findIndex((one) => one.id === id) === i && !has(items, id),
    );
    const above = items.filter((item) => item.late && !has(last, item.id) && stay.some((one) => inOrder(item, one) < 0));
    setLast(items);
    setKept(stay);
    setWaiting(new Set(stay.length > 0 ? [...waiting, ...above.map(({ id }) => id)] : []));
    setOpened(null);
  }

  const rows = [...items.filter(({ id }) => !waiting.has(id)), ...kept].sort(inOrder);
  if (rows.length === 0) return null;
  return (
    <ul className={styles.rows}>
      {rows.map((item) => {
        const { id, title, type, course } = item;
        const Icon = KIND_ICONS[type];
        const done = marks.get(id) === true;
        return (
          <Row
            key={id}
            eventId={id}
            onOpen={() => setOpened(id)}
            done={done}
            lead={<DateCell date={item.date} />}
            title={title}
            meta={
              <>
                {item.late && !done ? (
                  <StatusTag tone="strong" icon={<ClockAlert />} className={styles.tag}>
                    Past due
                  </StatusTag>
                ) : (
                  <span className={styles.kind}>
                    <Icon aria-hidden="true" />
                    {EVENT_WORDS[type]}
                  </span>
                )}
                {course ? <CourseTag course={course} /> : null}
                <span>{item.when}</span>
              </>
            }
            trailing={type === "assignment" ? <DoneButton eventId={id} title={title} done={done && !items.includes(item)} size="s" /> : undefined}
          />
        );
      })}
    </ul>
  );
}
