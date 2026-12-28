"use client";

import { Copy, FileDown } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { Sheet } from "@/components/ui/Dialog";
import { Checkbox } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useAsyncButton } from "@/components/ui/useAsyncButton";
import { download, type ApiFailure } from "@/lib/client/api";
import { closePanel } from "@/lib/client/panel";
import type { Activity } from "@/lib/data/activities";
import { activitiesToText, structureActivities } from "@/lib/logic/activityText";
import { activityExport, MAX_EXPORT } from "@/lib/schemas/activities";
import styles from "./export.module.css";

type Format = "text" | "docx";
const FORMATS = [
  { value: "text", label: "Text" },
  { value: "docx", label: "Word file" },
] as const;

const COPIED_MS = 2200;
/** The words while it works: none for a quick answer, then what is happening. */
const PUTTING_MS = 300;
const WRITING_MS = 1100;

/** `activities` newest first. The choice starts afresh every time the sheet opens. */
export function ExportSheet({ open, activities }: { open: boolean; activities: readonly Activity[] }) {
  const [round, setRound] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setRound(round + 1);
  }
  return (
    <Sheet open={open} onClose={closePanel} title="Export activities">
      <Export key={round} activities={activities} />
    </Sheet>
  );
}

const problem = (message: string): ApiFailure => ({ code: "invalid_input", message, fields: {} });

function Export({ activities }: { activities: readonly Activity[] }) {
  const newest = useMemo(() => activities.slice(0, MAX_EXPORT).map(({ id }) => id), [activities]);
  const [format, setFormat] = useState<Format>("text");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(newest));
  const [error, setError] = useState<ApiFailure | null>(null);
  const [said, setSaid] = useState("");
  const [copied, setCopied] = useState(false);
  const { state, run } = useAsyncButton();
  const preview = useRef<HTMLDivElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const sections = useMemo(() => structureActivities(activities), [activities]);
  const picked = activities.filter(({ id }) => chosen.has(id));
  const text = useMemo(() => activitiesToText(activities.filter(({ id }) => chosen.has(id))), [activities, chosen]);
  const tooMany = activities.length > MAX_EXPORT;

  const change = (next: ReadonlySet<string>) => {
    setChosen(next);
    setError(null);
    setSaid("");
    setCopied(false);
  };

  /** The rules of the server, in its words, before anything is sent. */
  const allowed = (): boolean => {
    const checked = activityExport.safeParse({ ids: picked.map(({ id }) => id), format });
    setError(checked.success ? null : problem(checked.error.issues[0]?.message ?? ""));
    return checked.success;
  };

  const copy = async () => {
    if (!allowed()) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      timers.current.push(setTimeout(() => setCopied(false), COPIED_MS));
    } catch {
      setError(problem("Your browser did not allow copying. Select the text and copy it yourself."));
      // It is selected already, so one key is enough.
      const box = preview.current;
      if (!box) return;
      box.focus();
      getSelection()?.selectAllChildren(box);
    }
  };

  const save = () => {
    if (!allowed()) return;
    void run(async () => {
      setSaid("");
      const words = [
        setTimeout(() => setSaid("Putting your activities in order"), PUTTING_MS),
        setTimeout(() => setSaid("Writing the file"), WRITING_MS),
      ];
      timers.current.push(...words);
      const answer = await download("POST", "/api/activities/export", { ids: picked.map(({ id }) => id), format });
      words.forEach(clearTimeout);
      setSaid(answer.ok ? "Your file is ready. Check your downloads." : "");
      if (!answer.ok) setError(inWords(answer.error));
      return answer.ok;
    });
  };

  return (
    <div className={styles.export}>
      <div className={styles.parts}>
        <SegmentedControl
          label="Format"
          options={FORMATS}
          value={format}
          fill
          onChange={(value) => {
            setFormat(value);
            setError(null);
            setSaid("");
          }}
        />

        <fieldset className={styles.choose}>
          <legend className="sr-only">Activities</legend>
          <div className={styles.head}>
            <p className={styles.count} role="status">
              {picked.length} of {activities.length} selected
            </p>
            <Button size="s" variant="ghost" onClick={() => change(new Set(newest))}>
              {tooMany ? `Select newest ${MAX_EXPORT}` : "Select all"}
            </Button>
            <Button size="s" variant="ghost" onClick={() => change(new Set())}>
              Clear
            </Button>
          </div>
          {tooMany ? <p className={styles.limit}>One file holds up to {MAX_EXPORT} activities. It starts with the newest.</p> : null}
          <div className={styles.list}>
            {sections.map(({ category, heading, entries }) => (
              <div key={category} role="group" aria-label={heading}>
                <p className={styles.category} aria-hidden="true">
                  {heading}
                </p>
                {entries.map(({ id, title, organisation, period }) =>
                  id ? (
                    <Checkbox
                      key={id}
                      label={title}
                      hint={[organisation, period].filter(Boolean).join(", ") || undefined}
                      checked={chosen.has(id)}
                      onChange={(event) => {
                        const next = new Set(chosen);
                        if (event.target.checked) next.add(id);
                        else next.delete(id);
                        change(next);
                      }}
                    />
                  ) : null,
                )}
              </div>
            ))}
          </div>
        </fieldset>

        {format === "text" && text ? (
          <div ref={preview} role="region" aria-label="Preview" tabIndex={0} className={`${styles.preview} mat-card raise-s`}>
            {text}
          </div>
        ) : null}
      </div>

      <div className={`${styles.bar} mat-card`}>
        <FormError error={error} />
        {format === "docx" && !error ? (
          <p role="status" className={styles.said}>
            {said}
          </p>
        ) : null}
        {format === "text" ? (
          <Button variant="accent" block iconStart={<Copy />} state={copied ? "success" : "idle"} onClick={() => void copy()}>
            <span className={styles.either}>
              <span className={cx(copied && styles.away)}>Copy text</span>
              <span className={cx(!copied && styles.away)}>Copied</span>
            </span>
          </Button>
        ) : (
          <Button variant="accent" block iconStart={<FileDown />} state={state} onClick={save}>
            Download Word file
          </Button>
        )}
      </div>
    </div>
  );
}

/** "Too many tries" says how long to wait. Nothing was typed here, so the offline text of the forms would not be true. */
function inWords(error: ApiFailure): ApiFailure {
  if (error.code === "rate_limited" || error.code === "unauthenticated" || error.code === "csrf_invalid") return error;
  return problem(
    error.code === "offline" ? "You are offline. Try again when you are connected." : "We could not make the export. Try again.",
  );
}
