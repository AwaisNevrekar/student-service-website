"use client";

import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { useForm } from "@/components/auth/useForm";
import { toMoment } from "@/components/forms/moments";
import { reminderSentence } from "@/components/forms/reminderWords";
import { Button } from "@/components/ui/Button";
import { DateTimeInput, Select, TextInput } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useAccount } from "@/lib/client/account";
import { api } from "@/lib/client/api";
import { addDays } from "@/lib/logic";
import { newEvent } from "@/lib/schemas/events";
import type { AddedCourse, AddedDeadline, StepHandle } from "./types";
import styles from "./welcome.module.css";

type Kind = "assignment" | "exam";
const KINDS = [
  { value: "assignment", label: "Assignment" },
  { value: "exam", label: "Exam" },
] as const;
const TIMES: Record<Kind, string> = { assignment: "23:59", exam: "09:00" };

export function DeadlineStep({ ref, courses, today, onDate, onAdded }: {
  ref: Ref<StepHandle>;
  courses: AddedCourse[];
  today: string;
  onDate: (date: string) => void;
  onAdded: (deadline: AddedDeadline) => void;
}) {
  const { timezone, defaultReminderOffsets } = useAccount();
  const [kind, setKind] = useState<Kind>("assignment");
  const [date, setDate] = useState("");
  /** Follows the kind until the student sets it. */
  const [time, setTime] = useState<string | null>(null);
  const clock = time ?? TIMES[kind];
  const saved = useRef(false);

  const { form, errors, failure, round, submit, recheck } = useForm({
    schema: newEvent,
    read: (element) => {
      const values = new FormData(element);
      return {
        type: kind,
        title: values.get("title"),
        startsAt: toMoment(date, clock, timezone)?.toISOString(),
        courseId: values.get("courseId") || null,
      };
    },
    send: async (input, element) => {
      const answer = await api("POST", "/api/events", { ...input, startsAt: input.startsAt.toISOString() }, { stay: true });
      if (!answer.ok) return answer.error;
      saved.current = true;
      onAdded({ title: input.title, date, time: clock });
      element.reset();
      setDate("");
      return null;
    },
  });
  useImperativeHandle(ref, () => ({
    saveTyped: async () => {
      const title = form.ref.current?.elements.namedItem("title") as HTMLInputElement | null;
      return (!title?.value.trim() && date === "") || submit();
    },
  }));

  const choose = (next: string) => {
    setDate(next);
    onDate(next);
  };
  const reminders = reminderSentence(defaultReminderOffsets);
  const quick = [
    ["Today", today],
    ["Tomorrow", addDays(today, 1)],
    ["In 1 week", addDays(today, 7)],
  ] as const;
  // One message for both parts of the moment: it belongs to the part that is missing.
  const missing = errors.startsAt;

  return (
    <>
      <h1 id="step-title" tabIndex={-1} aria-describedby="step-count">
        What is due next?
      </h1>
      <p className={styles.words}>Add one assignment or exam.{reminders ? ` We will remind you ${reminders}.` : ""}</p>
      <form {...form} className={styles.form}>
        <SegmentedControl label="Kind" hideLabel fill options={KINDS} value={kind} onChange={setKind} />
        <TextInput label="Title" name="title" autoComplete="off" error={errors.title} />
        <div className={styles.moment}>
          <DateTimeInput
            label={kind === "assignment" ? "Due date" : "Date"}
            value={date}
            error={missing && !toMoment(date, "12:00", timezone) ? "Choose a date." : undefined}
            onChange={(event) => choose(event.target.value)}
          />
          <DateTimeInput
            label={kind === "assignment" ? "Due time" : "Starts"}
            kind="time"
            value={clock}
            error={missing && !clock ? "Choose a time." : undefined}
            onChange={(event) => setTime(event.target.value)}
          />
          <div className={styles.quick}>
            {quick.map(([label, day]) => (
              <Button key={label} size="s" aria-pressed={date === day} onClick={() => choose(day)}>
                {label}
              </Button>
            ))}
          </div>
        </div>
        {courses.length > 0 ? (
          <Select label="Course" optional name="courseId" error={errors.courseId} onChange={() => recheck("courseId")}>
            <option value="">No course</option>
            {courses.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        ) : null}
        <FormError key={round} error={failure} />
      </form>
    </>
  );
}
