"use client";

import { Check } from "lucide-react";
import { useId, useImperativeHandle, useState, type Ref } from "react";
import { useForm } from "@/components/auth/useForm";
import { Button } from "@/components/ui/Button";
import { CoursePattern } from "@/components/ui/CoursePattern";
import { DateTimeInput } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { useAccount } from "@/lib/client/account";
import { api, type ApiFailure } from "@/lib/client/api";
import { z } from "zod";
import { meetingInput } from "@/lib/schemas/courses";
import type { AddedCourse, ClassTime, StepHandle } from "./types";
import styles from "./welcome.module.css";

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const short = (day: number): string => (DAY_NAMES[day] ?? "").slice(0, 3);

const minutes = (time: unknown): number => {
  const [hour, minute] = String(time).split(":").map(Number);
  return (hour ?? Number.NaN) * 60 + (minute ?? Number.NaN);
};
/** The route's own rules for one class, with one or more days in place of one. */
const manyDays = z.strictObject({
  weekdays: z.array(z.number()).min(1, "Choose at least one day."),
  time: meetingInput,
});

/** "Mon", "Mon and Wed", "Mon, Wed and Fri" */
const together = (days: number[]): string => {
  const words = days.map(short);
  return words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : (words[0] ?? "");
};

export function TimesStep({ ref, courses, onAdded }: {
  ref: Ref<StepHandle>;
  courses: AddedCourse[];
  onAdded: (courseId: string, times: ClassTime[]) => void;
}) {
  const id = useId();
  const { weekStart } = useAccount();
  const [chosen, setChosen] = useState(() => (courses.find(({ times }) => times.length === 0) ?? courses[0])?.id ?? "");
  const [days, setDays] = useState<number[]>([]);
  const week = Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7);
  const course = courses.find((one) => one.id === chosen) ?? courses[0];

  const { form, state, errors, failure, round, submit, recheck } = useForm({
    schema: manyDays,
    read: (element) => {
      const values = new FormData(element);
      return {
        weekdays: days,
        time: { weekday: days[0] ?? 0, startMinute: minutes(values.get("start")), endMinute: minutes(values.get("end")) },
      };
    },
    send: async ({ weekdays, time: { startMinute, endMinute } }) => {
      if (!course) return null;
      const saved: ClassTime[] = [];
      const left: number[] = [];
      let error: ApiFailure | null = null;
      for (const weekday of weekdays) {
        const time = { weekday, startMinute, endMinute };
        const answer = await api("POST", `/api/courses/${course.id}/meetings`, time, { stay: true });
        if (answer.ok) saved.push(time);
        else {
          left.push(weekday);
          error = answer.error;
        }
      }
      if (saved.length > 0) onAdded(course.id, saved);
      setDays(left);
      if (error) {
        const some = `${together(saved.map(({ weekday }) => weekday))} were saved. ${together(left)} were not. Try again for those.`;
        return saved.length > 0 ? { ...error, fields: {}, message: some } : error;
      }
      // On to the next course that has no times yet.
      const next = courses.find((one) => one.id !== course.id && one.times.length === 0);
      if (next) setChosen(next.id);
      return null;
    },
  });
  useImperativeHandle(ref, () => ({ saveTyped: async () => days.length === 0 || submit() }));

  const toggle = (day: number) => {
    const next = days.includes(day) ? days.filter((one) => one !== day) : [...days, day];
    setDays(week.filter((one) => next.includes(one)));
  };
  const dayError = days.length === 0 ? errors.weekdays : undefined;

  return (
    <>
      <h1 id="step-title" tabIndex={-1} aria-describedby="step-count">
        When are your classes?
      </h1>
      <p className={styles.words}>Then you can mark each class with one tap. Skip this if your timetable is not ready.</p>
      <form {...form} className={styles.form}>
        <fieldset className={styles.group}>
          <legend>Course</legend>
          <div className={styles.choices}>
            {courses.map(({ id: value, name, pattern }) => (
              <label key={value} className={styles.choice}>
                <input
                  type="radio"
                  name="course"
                  className="sr-only"
                  checked={value === course?.id}
                  onChange={() => setChosen(value)}
                />
                <CoursePattern pattern={pattern} />
                <span>{name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className={styles.group} aria-describedby={`${id}-days`}>
          <legend>Days</legend>
          <div className={styles.days}>
            {week.map((day) => (
              <button
                key={day}
                type="button"
                className={styles.day}
                aria-label={DAY_NAMES[day]}
                aria-pressed={days.includes(day)}
                data-invalid={dayError ? "" : undefined}
                onClick={() => toggle(day)}
              >
                <span>{short(day)}</span>
                <Check aria-hidden="true" />
              </button>
            ))}
          </div>
          <p id={`${id}-days`} className={styles.note} role={dayError ? "alert" : undefined} data-error={dayError ? "" : undefined}>
            {dayError ?? "Choose every day with this same time."}
          </p>
        </fieldset>
        <div className={styles.pair}>
          <DateTimeInput
            label="Starts"
            kind="time"
            name="start"
            defaultValue="09:00"
            error={errors["time.startMinute"]}
            onChange={() => recheck("time.startMinute")}
          />
          <DateTimeInput
            label="Ends"
            kind="time"
            name="end"
            defaultValue="10:00"
            error={errors["time.endMinute"]}
            onChange={() => recheck("time.endMinute")}
          />
        </div>
        <FormError key={round} error={failure} />
        <Button type="submit" variant="primary" state={state} className={styles.add}>
          Add these times
        </Button>
      </form>
    </>
  );
}
