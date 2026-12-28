"use client";

import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { ActivityForm } from "@/components/forms/ActivityForm";
import { CourseForm } from "@/components/forms/CourseForm";
import { EventForm } from "@/components/forms/EventForm";
import { DraftProvider, type Draft } from "@/components/forms/form";
import { FormSheet } from "@/components/forms/FormSheet";
import styles from "@/components/forms/forms.module.css";
import { KIND_ICONS } from "@/components/forms/kinds";
import { ScoreForm } from "@/components/forms/ScoreForm";
import { useAccount } from "@/lib/client/account";
import { useAddress } from "@/lib/client/address";
import { closePanel } from "@/lib/client/panel";
import { localDate } from "@/lib/logic";
import { ADD_KINDS, ADD_WORDS, courseInPath, forgetHandedOver, readHandedOver, type AddKind } from "./addKind";
import shell from "./shell.module.css";

/** Another kind is the same step: Back still closes the panel. */
function changeKind(kind: AddKind): void {
  const params = new URLSearchParams(location.search);
  params.set("add", kind);
  params.delete("id");
  const panel = (history.state as { panel?: boolean } | null)?.panel === true;
  history.replaceState({ panel }, "", `${location.pathname}?${params}`);
}

/** Add: one panel for the seven kinds. The forms are the ones that edit, too. */
export function AddPanel({ open, kind }: { open: boolean; kind: AddKind | null }) {
  return (
    <FormSheet open={open} onClose={closePanel} title="Add" className={shell.instant}>
      {kind ? <AddForms kind={kind} /> : null}
    </FormSheet>
  );
}

const isDate = (text: string | null): text is string => text !== null && /^\d{4}-\d{2}-\d{2}$/.test(text);

function AddForms({ kind }: { kind: AddKind }) {
  const name = useId();
  const draft = useState<Draft>({});
  const [title] = useState(readHandedOver);
  useEffect(forgetHandedOver, []);

  const { timezone } = useAccount();
  const pathname = usePathname();
  const params = useAddress();
  const courseId = courseInPath(pathname) ?? undefined;
  const chosenDay = params.get("date");
  const [today] = useState(() => localDate(new Date(), timezone));
  // The calendar starts on today, and leaves it out of the address.
  const date = pathname !== "/calendar" ? undefined : isDate(chosenDay) ? chosenDay : today;

  const shared = { canRepeat: true, onDone: closePanel };
  return (
    <DraftProvider value={draft}>
      <fieldset className={styles.group}>
        <legend className="sr-only">Kind</legend>
        <div className={styles.kinds}>
          {ADD_KINDS.map((one) => {
            const Icon = KIND_ICONS[one];
            return (
              <label key={one} className={styles.kind}>
                <input type="radio" className="sr-only" name={name} value={one} checked={one === kind} onChange={() => changeKind(one)} />
                <Icon aria-hidden="true" />
                {ADD_WORDS[one].name}
              </label>
            );
          })}
        </div>
      </fieldset>
      {kind === "score" ? (
        <ScoreForm {...shared} courseId={courseId} componentId={params.get("id") ?? undefined} />
      ) : kind === "course" ? (
        <CourseForm {...shared} start={{ name: title }} />
      ) : kind === "activity" ? (
        <ActivityForm {...shared} start={{ title }} />
      ) : (
        <EventForm {...shared} type={kind} start={{ title, date, courseId }} />
      )}
    </DraftProvider>
  );
}
