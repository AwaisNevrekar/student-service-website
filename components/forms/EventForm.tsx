"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { DateTimeInput, Switch, TextArea, TextInput } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { useAccount } from "@/lib/client/account";
import { api } from "@/lib/client/api";
import { openPanel } from "@/lib/client/panel";
import type { EventWithReminders } from "@/lib/data/events";
import { addDays, localDate } from "@/lib/logic";
import { newEvent, type EventType } from "@/lib/schemas/events";
import { CourseSelect } from "./CourseSelect";
import { DeleteButton } from "./DeleteButton";
import { EVENT_NAMES } from "./eventNames";
import { checkWith, FormFrame, MoreOptions, useAfterSave, useFirstField, useSave, useValues, type Errors } from "./form";
import styles from "./forms.module.css";
import { fromMoment, later, minutesBetween, toMoment, writtenMoment } from "./moments";
import { ReminderSlip } from "./ReminderSlip";

const HINTS: Partial<Record<EventType, string>> = {
  assignment: "Anything with a due date. You can mark it as done.",
  class: "For an extra class. Add weekly classes in the timetable of the course.",
};

type Values = {
  title: string;
  /** YYYY-MM-DD, in the account's zone like every date and time here. */
  date: string;
  allDay: boolean;
  dueTime: string;
  startTime: string;
  endTime: string;
  /** Empty: the same day. */
  endDate: string;
  courseId: string;
  reminderOffsets: number[];
  location: string;
  notes: string;
};

export type EventFormProps = {
  /** Editing: the saved item, from GET or PATCH /api/events/[eventId] or `getEvent()`. */
  event?: EventWithReminders;
  /** Adding: what to add. */
  type?: EventType;
  /** Adding: what is already filled in. */
  start?: { title?: string; date?: string; courseId?: string };
  /** Adding: offers "Save and add another". */
  canRepeat?: boolean;
  /** Close the panel, usually `closePanel`. Called after saving and after deleting. */
  onDone: () => void;
  /** Only when you need the saved item. The page is read again without it. */
  onSaved?: (event: EventWithReminders) => void;
};

function defaultsOf(event: EventWithReminders | undefined, type: EventType, start: EventFormProps["start"], zone: string, offsets: number[]) {
  const from = event ? fromMoment(event.startsAt, zone) : null;
  const to = event?.endsAt ? fromMoment(event.endsAt, zone) : null;
  const timed = event && !event.allDay ? from : null;
  const length = timed && to && to.date === timed.date ? minutesBetween(timed.time, to.time) : 60;
  const sameDay = !to || to.date === from?.date;
  return (typed: Partial<Values>): Values => ({
    title: event?.title ?? start?.title ?? "",
    date: from?.date ?? start?.date ?? "",
    allDay: event?.allDay ?? type === "custom",
    dueTime: timed?.time ?? "23:59",
    startTime: timed?.time ?? "09:00",
    // Moves with the start, and keeps the length.
    endTime: timed && !to ? "" : timed && to && !sameDay ? to.time : later(typed.startTime ?? timed?.time ?? "09:00", length),
    endDate: to && !sameDay ? to.date : "",
    courseId: event ? (event.courseId ?? "") : (start?.courseId ?? ""),
    reminderOffsets: event ? event.reminders.map(({ offsetMinutes }) => offsetMinutes) : offsets,
    location: event?.location ?? "",
    notes: event?.notes ?? "",
  });
}

const RENAME = { startsAt: "date", endsAt: "endTime" };

/** Assignments, exams, events and one-off classes, for adding and for editing. */
export function EventForm({ event, type: wanted = "assignment", start, canRepeat = false, onDone, onSaved }: EventFormProps) {
  const type = event?.type ?? wanted;
  const { timezone, defaultReminderOffsets } = useAccount();
  const router = useRouter();
  const pathname = usePathname();
  const afterSave = useAfterSave();
  const { field, focusFirst } = useFirstField();
  const { values, set, clear, dirty } = useValues<Values>(defaultsOf(event, type, start, timezone, defaultReminderOffsets));
  const [today] = useState(() => localDate(new Date(), timezone));
  const [added, setAdded] = useState("");

  const { allDay } = values;
  const isAssignment = type === "assignment";
  const clock = allDay ? "00:00" : isAssignment ? values.dueTime : values.startTime;
  const startsAt = toMoment(values.date, clock, timezone);
  // An event can run into another day. A saved exam or class that does so must keep its last day.
  const hasEndDate = !isAssignment && (allDay || type === "custom" || values.endDate !== "");

  const check = () => {
    const first: Errors = {};
    if (!toMoment(values.date, "12:00", timezone)) first.date = "Choose a date.";
    if (!clock) first[isAssignment ? "dueTime" : "startTime"] = "Choose a time.";
    let endsAt: Date | null = null;
    if (!isAssignment) {
      if (allDay) endsAt = values.endDate ? toMoment(values.endDate, "00:00", timezone) : null;
      else if (values.endTime) endsAt = toMoment(values.endDate || values.date, values.endTime, timezone);
      else if (values.endDate) first.endTime = "Choose a time.";
    }
    const { title, reminderOffsets, location, notes, courseId } = values;
    const body = {
      type,
      title,
      startsAt: (startsAt ?? new Date(Date.UTC(2000, 0, 2))).toISOString(),
      ...(!isAssignment && { endsAt: endsAt?.toISOString() ?? null }),
      allDay,
      courseId: courseId || null,
      reminderOffsets,
      location,
      notes,
    };
    const checked = checkWith(newEvent, body, allDay ? { ...RENAME, endsAt: "endDate" } : RENAME, first);
    // Without a date there is nothing to compare the end with yet.
    if (!checked.ok && first.date) delete checked.errors.endTime;
    return checked;
  };

  const control = useSave({
    check,
    // The kind of a saved item does not change here.
    send: ({ type: kind, ...rest }) =>
      event
        ? api<EventWithReminders>("PATCH", `/api/events/${event.id}`, rest, { stay: true })
        : api<EventWithReminders>("POST", "/api/events", { type: kind, ...rest }, { stay: true }),
    rename: allDay ? { ...RENAME, endsAt: "endDate" } : RENAME,
    dirty,
    onSaved: (saved, again) => {
      const words = `${EVENT_NAMES[saved.type]} added. ${writtenMoment(new Date(saved.startsAt), saved.allDay, timezone)}.`;
      onSaved?.(saved);
      if (again) {
        setAdded(words);
        clear(["courseId"]);
        focusFirst();
        afterSave();
        return;
      }
      if (event) toast({ title: "Changes saved." });
      else {
        // The item opens on the page behind when that page can show it, otherwise in the calendar.
        const here = pathname === "/dashboard" || pathname === "/calendar" || pathname.startsWith("/courses/");
        const view = () => (here ? openPanel({ event: saved.id }) : router.push(`/calendar?event=${saved.id}`));
        toast({ title: words, action: { label: "View", onClick: view }, duration: 8000 });
      }
      afterSave(onDone);
    },
  });

  const { errors } = control;
  const change = (next: Partial<Values>, ...also: string[]) => {
    setAdded("");
    set(next);
    control.touched([...Object.keys(next), ...also]);
  };
  const quick = [
    ["Today", today],
    ["Tomorrow", addDays(today, 1)],
    ["In 1 week", addDays(today, 7)],
  ] as const;

  return (
    <FormFrame
      control={control}
      saveLabel={event ? "Save changes" : "Save"}
      canRepeat={canRepeat && !event}
      added={added}
      extra={
        event ? (
          <DeleteButton
            path={`/api/events/${event.id}`}
            title={`Delete "${event.title}"?`}
            text="Its reminders are deleted too. You cannot undo this."
            done={`${EVENT_NAMES[event.type]} deleted.`}
            onDone={onDone}
          />
        ) : undefined
      }
    >
      {!event && HINTS[type] ? <p className={`${styles.note} ${styles.about}`}>{HINTS[type]}</p> : null}
      <TextInput
        ref={field}
        label="Title"
        data-autofocus
        autoComplete="off"
        value={values.title}
        error={errors.title}
        onChange={(e) => change({ title: e.target.value })}
      />
      <div className={styles.pair}>
        <DateTimeInput
          className={styles.tight}
          label={isAssignment ? "Due date" : "Date"}
          value={values.date}
          error={errors.date}
          onChange={(e) => change({ date: e.target.value }, "endTime", "endDate")}
        />
        {allDay ? (
          isAssignment ? null : (
            <DateTimeInput
              className={styles.tight}
              label="Ends"
              optional
              min={values.date || undefined}
              value={values.endDate}
              error={errors.endDate}
              onChange={(e) => change({ endDate: e.target.value })}
            />
          )
        ) : isAssignment ? (
          <DateTimeInput
            className={styles.tight}
            label="Due time"
            kind="time"
            value={values.dueTime}
            error={errors.dueTime}
            onChange={(e) => change({ dueTime: e.target.value })}
          />
        ) : null}
      </div>
      <div className={styles.quick}>
        {quick.map(([label, date]) => (
          <Button key={label} size="s" aria-pressed={values.date === date} onClick={() => change({ date }, "endTime", "endDate")}>
            {label}
          </Button>
        ))}
      </div>
      {allDay || isAssignment ? null : (
        <div className={styles.pair}>
          <DateTimeInput
            label="Starts"
            kind="time"
            value={values.startTime}
            error={errors.startTime}
            onChange={(e) => change({ startTime: e.target.value }, "endTime")}
          />
          <DateTimeInput
            label="Ends"
            optional
            kind="time"
            value={values.endTime}
            error={errors.endTime}
            onChange={(e) => change({ endTime: e.target.value })}
          />
        </div>
      )}
      <Switch
        label={isAssignment ? "No exact time" : "All day"}
        hint={allDay ? "Reminders count back from 09:00 on that day." : undefined}
        checked={allDay}
        onChange={(e) => change({ allDay: e.target.checked }, "date", "dueTime", "startTime", "endTime", "endDate")}
      />
      <CourseSelect
        optional
        value={values.courseId}
        saved={event?.course}
        error={errors.courseId}
        onChange={(courseId) => change({ courseId })}
      />
      <ReminderSlip
        value={values.reminderOffsets}
        startsAt={startsAt}
        allDay={allDay}
        saved={event?.reminders}
        error={errors.reminderOffsets}
        onChange={(reminderOffsets) => change({ reminderOffsets })}
      />
      <MoreOptions
        names={["location", "notes", ...(hasEndDate && !allDay ? ["endDate"] : [])]}
        errors={errors}
        startOpen={Boolean(event && (event.location || event.notes))}
      >
        {hasEndDate && !allDay ? (
          <DateTimeInput
            label="End date"
            optional
            min={values.date || undefined}
            value={values.endDate}
            error={errors.endDate}
            onChange={(e) => change({ endDate: e.target.value }, "endTime")}
          />
        ) : null}
        <TextInput
          label="Location"
          optional
          autoComplete="off"
          value={values.location}
          error={errors.location}
          onChange={(e) => change({ location: e.target.value })}
        />
        <TextArea label="Notes" optional value={values.notes} error={errors.notes} onChange={(e) => change({ notes: e.target.value })} />
      </MoreOptions>
    </FormFrame>
  );
}
