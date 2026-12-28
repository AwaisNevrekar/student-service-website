"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { CoursePattern } from "@/components/ui/CoursePattern";
import { TextInput } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { BRAND } from "@/lib/brand";
import { useAccount } from "@/lib/client/account";
import { api, type ApiResult } from "@/lib/client/api";
import { forgetCourses, useCourses } from "@/lib/client/courses";
import type { Course, CourseDetail } from "@/lib/data/courses";
import { nextPattern, PATTERN_COUNT } from "@/lib/logic";
import { courseInput } from "@/lib/schemas/courses";
import { checkWith, FormFrame, MoreOptions, toNumber, toText, useAfterSave, useFirstField, useSave, useValues } from "./form";
import styles from "./forms.module.css";

type Values = {
  /** The course name. Named `title` so that Add carries it over between kinds. */
  title: string;
  code: string;
  pattern: number;
  targetGrade: string;
  plannedClasses: string;
  minAttendance: string;
  attendedBefore: string;
  missedBefore: string;
};

const NUMBERS = ["targetGrade", "plannedClasses", "minAttendance", "attendedBefore", "missedBefore"] as const;

export type CourseFormProps = {
  /** Editing: the saved course. */
  course?: Course;
  /** Opens the options and puts the cursor in this field, for links such as "Change the total". */
  startAt?: (typeof NUMBERS)[number];
  /** Adding: what is already filled in. */
  start?: { name?: string };
  canRepeat?: boolean;
  /** Close the panel, usually `closePanel`. */
  onDone: () => void;
  onSaved?: (course: Course) => void;
};

/** 0 is what an empty field means, so it is shown as one. */
const count = (value: number | undefined): string => (value ? String(value) : "");

export function CourseForm({ course, startAt, start, canRepeat = false, onDone, onSaved }: CourseFormProps) {
  const { defaultMinAttendance } = useAccount();
  const router = useRouter();
  const group = useId();
  const afterSave = useAfterSave();
  const { field, focusFirst } = useFirstField();
  const { courses } = useCourses();
  const [added, setAdded] = useState("");

  const { values, set, clear, dirty } = useValues<Values>({
    title: course?.name ?? start?.name ?? "",
    code: course?.code ?? "",
    // The same choice the server makes.
    pattern: course?.pattern ?? nextPattern((courses ?? []).map((one) => one.course.pattern)),
    targetGrade: toText(course?.targetGrade),
    plannedClasses: count(course?.plannedClasses),
    minAttendance: toText(course?.minAttendance ?? defaultMinAttendance),
    attendedBefore: count(course?.attendedBefore),
    missedBefore: count(course?.missedBefore),
  });

  const check = () => {
    const whole = (text: string) => toNumber(text) ?? 0;
    const targetGrade = toNumber(values.targetGrade);
    return checkWith(
      courseInput,
      {
        name: values.title,
        code: values.code,
        // Left out until the list is here, so the server chooses the pattern that is free.
        ...((course || courses) && { pattern: values.pattern }),
        ...(targetGrade !== undefined && { targetGrade }),
        plannedClasses: whole(values.plannedClasses),
        minAttendance: toNumber(values.minAttendance) ?? Number.NaN,
        attendedBefore: whole(values.attendedBefore),
        missedBefore: whole(values.missedBefore),
      },
      { name: "title" },
    );
  };

  const control = useSave({
    check,
    send: async (body): Promise<ApiResult<Course>> => {
      if (!course) return api<Course>("POST", "/api/courses", body, { stay: true });
      // Null takes the target away.
      const answer = await api<CourseDetail>("PATCH", `/api/courses/${course.id}`, { targetGrade: null, ...body }, { stay: true });
      return answer.ok ? { ok: true, data: answer.data.course } : answer;
    },
    rename: { name: "title" },
    dirty,
    onSaved: (saved, again) => {
      onSaved?.(saved);
      forgetCourses();
      if (again) {
        setAdded(`${saved.name} added.`);
        clear([]);
        focusFirst();
        afterSave();
        return;
      }
      if (course) toast({ title: "Changes saved." });
      else {
        const open = () => router.push(`/courses/${saved.id}`);
        toast({ title: `${saved.name} added.`, action: { label: "Open", onClick: open }, duration: 8000 });
      }
      afterSave(onDone);
    },
  });

  const { errors } = control;
  const change = (next: Partial<Values>) => {
    setAdded("");
    set(next);
    control.touched(Object.keys(next));
  };
  const number = (name: (typeof NUMBERS)[number]) => ({
    inputMode: name === "targetGrade" || name === "minAttendance" ? ("decimal" as const) : ("numeric" as const),
    autoComplete: "off",
    value: values[name],
    error: errors[name],
    "data-autofocus": startAt === name ? "" : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => change({ [name]: e.target.value }),
  });

  return (
    <FormFrame control={control} saveLabel={course ? "Save changes" : "Save"} canRepeat={canRepeat && !course} added={added}>
      <TextInput
        ref={field}
        label="Course name"
        data-autofocus={startAt ? undefined : ""}
        autoComplete="off"
        value={values.title}
        error={errors.title}
        onChange={(e) => change({ title: e.target.value })}
      />
      <TextInput
        label="Course code"
        optional
        hint="For example MATH 104"
        autoComplete="off"
        value={values.code}
        error={errors.code}
        onChange={(e) => change({ code: e.target.value })}
      />
      <MoreOptions names={["pattern", ...NUMBERS]} errors={errors} startOpen={startAt !== undefined}>
        <fieldset className={styles.group} aria-describedby={`${group}-hint`}>
          <legend className={styles.legend}>Card pattern</legend>
          <div className={styles.patterns}>
            {Array.from({ length: PATTERN_COUNT }, (_, pattern) => (
              <label key={pattern} className={styles.patternChoice}>
                <input
                  type="radio"
                  className="sr-only"
                  name={group}
                  aria-label={`Pattern ${pattern + 1}`}
                  checked={values.pattern === pattern}
                  onChange={() => change({ pattern })}
                />
                <CoursePattern pattern={pattern} size="m" />
              </label>
            ))}
          </div>
          <p id={`${group}-hint`} className={styles.note}>
            Helps you spot the course. We chose one for you.
          </p>
        </fieldset>
        <h3 className={styles.section}>For the grade</h3>
        <TextInput label="Target grade (%)" optional hint="The final grade you want" after="%" {...number("targetGrade")} />
        <h3 className={styles.section}>For attendance</h3>
        <TextInput
          label="Classes in the whole term"
          optional
          hint="Count every class, also the ones that already happened. Your course outline may say."
          {...number("plannedClasses")}
        />
        <TextInput label="Minimum attendance (%)" hint="Check the rule of your university." after="%" {...number("minAttendance")} />
        <div>
          <div className={styles.pair}>
            <TextInput label="Attended so far" optional {...number("attendedBefore")} />
            <TextInput label="Missed so far" optional {...number("missedBefore")} />
          </div>
          <p className={styles.note}>Classes before you started using {BRAND}</p>
        </div>
      </MoreOptions>
    </FormFrame>
  );
}
