"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DeleteButton } from "@/components/forms/DeleteButton";
import { checkWith, FormFrame, toNumber, toText, useAfterSave, useFirstField, useSave, useValues } from "@/components/forms/form";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { api } from "@/lib/client/api";
import { forgetCourses } from "@/lib/client/courses";
import type { GradeComponent } from "@/lib/data/courses";
import { componentInput } from "@/lib/schemas/grades";
import styles from "./panels.module.css";
import { KIND_NAMES, type Kind, type Part } from "./partKinds";
import { forgetStart, readStart } from "./panelStart";
import { Tiles } from "./Tiles";

type Values = { name: string; kind: Kind; weight: string; expectedCount: string };

const KINDS = (Object.keys(KIND_NAMES) as Kind[]).map((value) => ({ value, label: KIND_NAMES[value] }));

export function ComponentForm({ courseId, part, parts, onDone }: {
  courseId: string;
  /** Editing: the saved part. */
  part?: Part;
  /** All parts of the course, in their order. */
  parts: readonly Part[];
  onDone: () => void;
}) {
  const afterSave = useAfterSave();
  const { field, focusFirst } = useFirstField();
  const [added, setAdded] = useState("");
  // From a starter. Only the first one: what comes after it is another part.
  const [starter, setStarter] = useState(() => (part ? undefined : readStart().kind));
  useEffect(forgetStart, []);

  const { values, set, clear, dirty } = useValues<Values>((typed) => {
    const chosen = typed.kind ?? starter;
    return {
      name: part?.name ?? (chosen ? KIND_NAMES[chosen] : ""),
      kind: part?.kind ?? starter ?? "other",
      weight: toText(part?.weight),
      expectedCount: toText(part?.expectedCount ?? 1),
    };
  });

  const control = useSave({
    check: () =>
      checkWith(componentInput, {
        name: values.name,
        kind: values.kind,
        weight: toNumber(values.weight),
        expectedCount: toNumber(values.expectedCount) ?? Number.NaN,
      }),
    send: (body) =>
      part
        ? api<GradeComponent>("PATCH", `/api/components/${part.id}`, body, { stay: true })
        : api<GradeComponent>("POST", `/api/courses/${courseId}/components`, body, { stay: true }),
    dirty,
    onSaved: (saved, again) => {
      forgetCourses();
      if (again) {
        setAdded(`${saved.name} added.`);
        setStarter(undefined);
        clear([]);
        focusFirst();
        afterSave();
        return;
      }
      toast({ title: part ? "Changes saved." : `${saved.name} added.` });
      afterSave(onDone);
    },
  });

  const { errors } = control;
  const change = (next: Partial<Values>) => {
    setAdded("");
    set(next);
    control.touched(Object.keys(next));
  };
  const count = part?.scores.length ?? 0;

  return (
    <FormFrame
      control={control}
      saveLabel={part ? "Save changes" : "Save"}
      canRepeat={!part}
      added={added}
      extra={
        part ? (
          <DeleteButton
            path={`/api/components/${part.id}`}
            title={`Delete ${part.name}?`}
            text={`${count === 0 ? "" : count === 1 ? "Its 1 score is deleted too. " : `Its ${count} scores are deleted too. `}You cannot undo this.`}
            done={`${part.name} deleted.`}
            onDone={() => {
              forgetCourses();
              onDone();
            }}
          />
        ) : undefined
      }
    >
      <TextInput
        ref={field}
        label="Part name"
        data-autofocus={starter ? undefined : ""}
        autoComplete="off"
        value={values.name}
        error={errors.name}
        onChange={(event) => change({ name: event.target.value })}
      />
      <Tiles
        legend="Kind"
        columns={3}
        options={KINDS}
        chosen={[values.kind]}
        error={errors.kind}
        onChange={([kind]) => change({ kind, ...(values.name.trim() === "" && { name: undefined }) })}
      />
      <TextInput
        label="Weight (%)"
        data-autofocus={starter ? "" : undefined}
        inputMode="decimal"
        autoComplete="off"
        after="%"
        hint="How much of the final grade this part is worth"
        value={values.weight}
        error={errors.weight}
        onChange={(event) => change({ weight: event.target.value })}
      />
      <TextInput
        label="How many scores will it have?"
        inputMode="numeric"
        autoComplete="off"
        hint="For example 5 quizzes. Use 1 for a single exam."
        value={values.expectedCount}
        error={errors.expectedCount}
        onChange={(event) => change({ expectedCount: event.target.value })}
      />
      {part && parts.length > 1 ? <Mover part={part} parts={parts} /> : null}
    </FormFrame>
  );
}

/** Moves the part at once, also when the rest of the form is not saved. */
function Mover({ part, parts }: { part: Part; parts: readonly Part[] }) {
  const router = useRouter();
  const afterSave = useAfterSave();
  const [place, setPlace] = useState(() => parts.findIndex(({ id }) => id === part.id));
  const [busy, setBusy] = useState(false);
  const move = async (position: number) => {
    if (busy || position < 0 || position >= parts.length) return;
    setBusy(true);
    setPlace(position);
    const answer = await api<GradeComponent>("PATCH", `/api/components/${part.id}`, { position }, { stay: true });
    setBusy(false);
    if (answer.ok) {
      forgetCourses();
      // The student may have closed the sheet before the answer came. Then nothing else reads the page again.
      if (new URLSearchParams(location.search).get("edit") === "component") afterSave();
      else router.refresh();
    } else {
      setPlace(place);
      toast({ title: answer.error.message, tone: "problem" });
    }
  };
  return (
    <div className={styles.mover}>
      <Button size="s" iconStart={<ArrowUp />} aria-disabled={place === 0} onClick={() => void move(place - 1)}>
        Move up
      </Button>
      <Button size="s" iconStart={<ArrowDown />} aria-disabled={place === parts.length - 1} onClick={() => void move(place + 1)}>
        Move down
      </Button>
      <p role="status">
        {place + 1} of {parts.length}
      </p>
    </div>
  );
}
