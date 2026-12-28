"use client";

import { Plus, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { DateTimeInput, Select, Switch, TextArea, TextInput } from "@/components/ui/Field";
import fieldStyles from "@/components/ui/fields.module.css";
import { toast } from "@/components/ui/Toast";
import { api } from "@/lib/client/api";
import type { Activity } from "@/lib/data/activities";
import { ACTIVITY_CATEGORIES, type ActivityCategory } from "@/lib/logic/activityText";
import { newActivity } from "@/lib/schemas/activities";
import { DeleteButton } from "./DeleteButton";
import { checkWith, FormFrame, MoreOptions, useAfterSave, useFirstField, useSave, useValues, type Errors } from "./form";
import styles from "./forms.module.css";
import { CATEGORY_WORDS } from "./kinds";

const MAX_POINTS = 8;

type Values = {
  category: ActivityCategory;
  title: string;
  organisation: string;
  startDate: string;
  endDate: string;
  /** "I still do this": saved as no end date. */
  ongoing: boolean;
  impact: string[];
  description: string;
};

export type ActivityFormProps = {
  /** Editing: the saved activity. */
  activity?: Activity;
  /** Adding: what is already filled in. */
  start?: { title?: string; category?: ActivityCategory };
  canRepeat?: boolean;
  /** Close the panel, usually `closePanel`. */
  onDone: () => void;
  onSaved?: (activity: Activity) => void;
};

export function ActivityForm({ activity, start, canRepeat = false, onDone, onSaved }: ActivityFormProps) {
  const afterSave = useAfterSave();
  const { field, focusFirst } = useFirstField();
  const [added, setAdded] = useState("");

  const { values, set, clear, dirty } = useValues<Values>({
    category: activity?.category ?? start?.category ?? "club",
    title: activity?.title ?? start?.title ?? "",
    organisation: activity?.organisation ?? "",
    startDate: activity?.startDate ?? "",
    endDate: activity?.endDate ?? "",
    ongoing: activity ? activity.startDate !== null && activity.endDate === null : true,
    impact: activity && activity.impact.length > 0 ? activity.impact : [""],
    description: activity?.description ?? "",
  });
  const ongoing = values.ongoing && values.startDate !== "";

  const check = () => {
    const first: Errors = {};
    // Without this, an empty end date would be saved as "I still do this".
    if (values.startDate && !ongoing && !values.endDate) first.endDate = "Choose a date.";
    const { category, title, organisation, description, impact } = values;
    return checkWith(
      newActivity,
      {
        category,
        title,
        organisation,
        startDate: values.startDate || null,
        endDate: ongoing ? null : values.endDate || null,
        description,
        impact,
      },
      {},
      first,
    );
  };

  const control = useSave({
    check,
    send: (body) =>
      activity
        ? api<Activity>("PATCH", `/api/activities/${activity.id}`, body, { stay: true })
        : api<Activity>("POST", "/api/activities", body, { stay: true }),
    dirty,
    onSaved: (saved, again) => {
      onSaved?.(saved);
      if (again) {
        setAdded("Activity added.");
        clear([]);
        focusFirst();
        afterSave();
        return;
      }
      toast({ title: activity ? "Changes saved." : "Activity added." });
      afterSave(onDone);
    },
  });

  const { errors } = control;
  const change = (next: Partial<Values>, ...also: string[]) => {
    setAdded("");
    set(next);
    control.touched([...Object.keys(next), ...also]);
  };

  return (
    <FormFrame
      control={control}
      saveLabel={activity ? "Save changes" : "Save"}
      canRepeat={canRepeat && !activity}
      added={added}
      extra={
        activity ? (
          <DeleteButton
            path={`/api/activities/${activity.id}`}
            title={`Delete "${activity.title}"?`}
            text="You cannot undo this."
            done="Activity deleted."
            onDone={onDone}
          />
        ) : undefined
      }
    >
      <Select
        label="Category"
        value={values.category}
        error={errors.category}
        onChange={(e) => change({ category: e.target.value as ActivityCategory })}
      >
        {ACTIVITY_CATEGORIES.map((category) => (
          <option key={category} value={category}>
            {CATEGORY_WORDS[category]}
          </option>
        ))}
      </Select>
      <TextInput
        ref={field}
        label="Title"
        data-autofocus
        hint="What you did or your role"
        autoComplete="off"
        value={values.title}
        error={errors.title}
        onChange={(e) => change({ title: e.target.value })}
      />
      <MoreOptions
        names={["organisation", "startDate", "endDate", "impact", "description"]}
        errors={errors}
        startOpen={activity !== undefined}
      >
        <TextInput
          label="Organisation"
          optional
          autoComplete="off"
          value={values.organisation}
          error={errors.organisation}
          onChange={(e) => change({ organisation: e.target.value })}
        />
        <div>
          <div className={styles.pair}>
            <DateTimeInput
              label="Start date"
              optional
              value={values.startDate}
              error={errors.startDate}
              onChange={(e) => change({ startDate: e.target.value }, "endDate")}
            />
            {ongoing ? (
              <div className={fieldStyles.field}>
                <p className={fieldStyles.caption}>End date</p>
                <p className={styles.stillActive}>Still active</p>
              </div>
            ) : (
              <DateTimeInput
                label="End date"
                optional={!values.startDate}
                min={values.startDate || undefined}
                value={values.endDate}
                error={errors.endDate}
                onChange={(e) => change({ endDate: e.target.value })}
              />
            )}
          </div>
          {values.startDate ? (
            <Switch label="I still do this" checked={values.ongoing} onChange={(e) => change({ ongoing: e.target.checked }, "endDate")} />
          ) : null}
        </div>
        <KeyPoints points={values.impact} errors={errors} onChange={(impact) => change({ impact }, ...values.impact.map((_, i) => `impact.${i}`))} />
        <TextArea
          label="Description"
          optional
          hint="Used on your CV only when there are no key points."
          value={values.description}
          error={errors.description}
          onChange={(e) => change({ description: e.target.value })}
        />
      </MoreOptions>
    </FormFrame>
  );
}

/** Up to 8 short lines. Enter goes to a new one, and an empty one is not saved. */
function KeyPoints({ points, errors, onChange }: { points: string[]; errors: Errors; onChange: (next: string[]) => void }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const texts = () => [...(box.current?.querySelectorAll("textarea") ?? [])];

  const add = (after = points.length - 1) => {
    if (points.length >= MAX_POINTS) {
      setFull(true);
      return;
    }
    onChange(points.toSpliced(after + 1, 0, ""));
    requestAnimationFrame(() => texts()[after + 1]?.focus());
  };
  const remove = (at: number) => {
    setFull(false);
    const next = points.toSpliced(at, 1);
    onChange(next.length > 0 ? next : [""]);
    requestAnimationFrame(() => texts()[Math.max(0, at - 1)]?.focus());
  };

  const wrong = full ? `You can add up to ${MAX_POINTS} points.` : errors.impact;
  return (
    <fieldset className={styles.group} aria-describedby={`${id}-hint`}>
      <legend className={styles.legend}>
        Key points <span className={fieldStyles.optional}>(optional)</span>
      </legend>
      <div ref={box} className={styles.points}>
        {points.map((point, i) => {
          const error = errors[`impact.${i}`];
          return (
            <div key={i} className={styles.point}>
              <div className={fieldStyles.well} data-invalid={error ? "" : undefined}>
                <textarea
                  rows={1}
                  aria-label={`Key point ${i + 1}`}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `${id}-${i}` : undefined}
                  className={cx(fieldStyles.control, styles.pointText)}
                  value={point}
                  onChange={(e) => onChange(points.with(i, e.target.value))}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                    e.preventDefault();
                    add(i);
                  }}
                />
              </div>
              {points.length > 1 ? (
                <IconButton label={`Delete key point ${i + 1}`} onClick={() => remove(i)}>
                  <X aria-hidden="true" />
                </IconButton>
              ) : null}
              {error ? (
                <p id={`${id}-${i}`} className={styles.pointError}>
                  {error}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
      <p id={`${id}-hint`} className={styles.note} data-error={wrong ? "" : undefined} role={wrong ? "alert" : undefined}>
        {wrong ?? "Start with a verb: led, built, organised. Add a number when you have one."}
      </p>
      <div>
        <Button size="s" iconStart={<Plus />} onClick={() => add()}>
          Add a point
        </Button>
      </div>
    </fieldset>
  );
}
