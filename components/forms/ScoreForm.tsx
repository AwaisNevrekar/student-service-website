"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { DateTimeInput, Select, TextInput } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { api } from "@/lib/client/api";
import { forgetCourses, useCourse, useCourses } from "@/lib/client/courses";
import { openPanel } from "@/lib/client/panel";
import type { CourseDetail, GradeScore } from "@/lib/data/courses";
import { decimal } from "@/lib/logic/format";
import { scoreInput } from "@/lib/schemas/grades";
import { CourseSelect } from "./CourseSelect";
import { DeleteButton } from "./DeleteButton";
import { checkWith, FormFrame, MoreOptions, toNumber, toText, useAfterSave, useFirstField, useSave, useValues, type Errors } from "./form";
import styles from "./forms.module.css";

type Part = CourseDetail["components"][number];

type Values = {
  courseId: string;
  componentId: string;
  score: string;
  maxScore: string;
  scoreTitle: string;
  scoredOn: string;
};

export type ScoreFormProps = {
  /** Editing: the saved score, from the course page. Its course and part are not asked again. */
  score?: GradeScore;
  /** Adding: the course that is already chosen. */
  courseId?: string;
  /** Adding: the part it belongs to, when the student already chose it. */
  componentId?: string;
  canRepeat?: boolean;
  /** Close the panel, usually `closePanel`. */
  onDone: () => void;
  onSaved?: (score: GradeScore) => void;
};

/** "Midterm", or "Quizzes 3" when more than one is expected. */
function nextTitle(part: Part | undefined): string {
  if (!part) return "";
  return part.expectedCount > 1 || part.scores.length > 0 ? `${part.name} ${part.scores.length + 1}` : part.name;
}

export function ScoreForm({ score, courseId: startCourse, componentId: startPart, canRepeat = false, onDone, onSaved }: ScoreFormProps) {
  const router = useRouter();
  const afterSave = useAfterSave();
  const { field, focusFirst } = useFirstField();
  const { courses } = useCourses();
  const [added, setAdded] = useState("");

  // Which course is shown decides which parts there are, so it is read before the other defaults.
  const [wantedCourse, setWantedCourse] = useState<string | null>(null);
  const { detail, error: courseError, reload } = useCourse(score ? null : (wantedCourse ?? startCourse ?? null) || null);
  const parts = detail?.components ?? null;

  // What a field showed when the student went into it. The course can arrive at that moment, and another default would
  // take away the selection: "10" typed over "100" would then become "5010".
  const [held, setHeld] = useState<{ maxScore?: string; scoreTitle?: string }>({});
  const release = () => setHeld({});

  const { values, set, clear, dirty } = useValues<Values>((typed) => {
    const only = parts?.length === 1 ? parts[0]?.id : undefined;
    const known = (id: string | undefined) => (id && parts?.some((part) => part.id === id) ? id : undefined);
    const componentId = known(typed.componentId) ?? known(startPart) ?? only ?? "";
    const part = parts?.find(({ id }) => id === componentId);
    return {
      courseId: startCourse ?? "",
      componentId: known(startPart) ?? only ?? "",
      score: toText(score?.score),
      maxScore: held.maxScore ?? (score ? toText(score.maxScore) : part ? toText(part.scores[0]?.maxScore ?? 100) : "100"),
      scoreTitle: held.scoreTitle ?? score?.title ?? nextTitle(part),
      scoredOn: score?.scoredOn ?? "",
    };
  });
  // Another kind of Add may have chosen the course already.
  if (!score && (wantedCourse ?? startCourse ?? "") !== values.courseId) setWantedCourse(values.courseId);

  const part = parts?.find(({ id }) => id === values.componentId);

  const check = () => {
    const first: Errors = {};
    if (!score && !values.courseId) first.courseId = "Choose a course.";
    else if (!score && !part) first.componentId = "Choose a part.";
    return checkWith(
      scoreInput,
      {
        title: values.scoreTitle,
        score: toNumber(values.score),
        maxScore: toNumber(values.maxScore),
        ...(values.scoredOn && { scoredOn: values.scoredOn }),
      },
      { title: "scoreTitle" },
      first,
    );
  };

  const control = useSave({
    check,
    send: (body) =>
      score
        ? api<GradeScore>("PATCH", `/api/scores/${score.id}`, { ...body, scoredOn: values.scoredOn || null }, { stay: true })
        : api<GradeScore>("POST", `/api/components/${values.componentId}/scores`, body, { stay: true }),
    rename: { title: "scoreTitle" },
    dirty,
    // The part, and with it the name and "out of", are only known once the course is here.
    ready: Boolean(score) || !values.courseId || parts !== null || courseError !== null,
    onSaved: (saved, again) => {
      onSaved?.(saved);
      forgetCourses();
      const course = values.courseId;
      const tell = async (say: (words: string) => void) => {
        const answer = await api<CourseDetail>("GET", `/api/courses/${course}`);
        const grade = answer.ok ? answer.data.grade : null;
        say(grade?.state === "graded" ? `Score added. Your grade is now ${decimal(grade.current)}%.` : "Score added.");
      };
      if (again) {
        void tell(setAdded);
        clear(["courseId"]);
        reload();
        focusFirst();
        afterSave();
        return;
      }
      if (score) toast({ title: "Changes saved." });
      else void tell((title) => toast({ title }));
      afterSave(onDone);
    },
  });

  const { errors } = control;
  const change = (next: Partial<Values>, ...also: string[]) => {
    setAdded("");
    set(next);
    control.touched([...Object.keys(next), ...also]);
  };

  if (!score && courses?.length === 0) {
    return (
      <div className={`${styles.notice} mat-sunken`}>
        <p>No courses yet.</p>
        <Button variant="accent" onClick={() => openPanel({ add: "course" })}>
          Add a course
        </Button>
      </div>
    );
  }

  return (
    <FormFrame
      control={control}
      saveLabel={score ? "Save changes" : "Save"}
      canRepeat={canRepeat && !score}
      added={added}
      extra={
        score ? (
          <DeleteButton
            path={`/api/scores/${score.id}`}
            title={`Delete ${score.title}?`}
            text="Your grade will change. You cannot undo this."
            done={`${score.title} deleted.`}
            onDone={onDone}
          />
        ) : undefined
      }
    >
      {score ? null : (
        <>
          <CourseSelect
            value={values.courseId}
            error={errors.courseId}
            onChange={(courseId) => {
              setWantedCourse(courseId);
              change({ courseId, componentId: undefined }, "componentId");
            }}
          />
          {parts?.length === 0 ? (
            <div className={`${styles.notice} mat-sunken`}>
              <p>This course has no parts yet. Add one first.</p>
              <Button onClick={() => router.push(`/courses/${values.courseId}?add=component`)}>Add a part</Button>
            </div>
          ) : (
            <Select
              label="Part"
              value={values.componentId}
              error={errors.componentId}
              disabled={!parts}
              aria-busy={values.courseId !== "" && !parts && !courseError}
              hint={
                courseError ? (
                  <>
                    We could not load this course.{" "}
                    <button type="button" className="link" onClick={reload}>
                      Try again
                    </button>
                  </>
                ) : undefined
              }
              onChange={(e) => change({ componentId: e.target.value, scoreTitle: undefined, maxScore: undefined })}
            >
              <option value="">{values.courseId ? "Choose a part" : "Choose a course first"}</option>
              {(parts ?? []).map((one) => (
                <option key={one.id} value={one.id}>
                  {one.name}
                </option>
              ))}
            </Select>
          )}
        </>
      )}
      <div className={styles.pair}>
        <TextInput
          ref={field}
          label="Score"
          data-autofocus
          inputMode="decimal"
          autoComplete="off"
          value={values.score}
          error={errors.score}
          onChange={(e) => change({ score: e.target.value })}
        />
        <TextInput
          label="Out of"
          inputMode="decimal"
          autoComplete="off"
          value={values.maxScore}
          error={errors.maxScore}
          onFocus={() => setHeld({ maxScore: values.maxScore })}
          onBlur={release}
          onChange={(e) => change({ maxScore: e.target.value }, "score")}
        />
      </div>
      <TextInput
        label="Name of this score"
        autoComplete="off"
        value={values.scoreTitle}
        error={errors.scoreTitle}
        onFocus={() => setHeld({ scoreTitle: values.scoreTitle })}
        onBlur={release}
        onChange={(e) => change({ scoreTitle: e.target.value })}
      />
      <MoreOptions names={["scoredOn"]} errors={errors} startOpen={Boolean(score?.scoredOn)}>
        <DateTimeInput
          label="Date"
          optional
          value={values.scoredOn}
          error={errors.scoredOn}
          onChange={(e) => change({ scoredOn: e.target.value })}
        />
      </MoreOptions>
    </FormFrame>
  );
}
