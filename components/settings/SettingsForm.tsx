"use client";

import { useState, type ReactNode } from "react";
import { ReminderPicker } from "@/components/forms/ReminderPicker";
import { toNumber } from "@/components/forms/form";
import { StampMark } from "@/components/stamp/StampMark";
import { Select, Switch, TextInput } from "@/components/ui/Field";
import { useAccount } from "@/lib/client/account";
import { updateAccountInput } from "@/lib/schemas/account";
import styles from "./settings.module.css";
import { useSetting, type Note } from "./useSetting";
import type { ZoneGroup } from "./zones";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** A setting on its line, with room kept for the stamp that says it is saved. */
function Line({ note, error, children }: { note: Note; error?: string; children: ReactNode }) {
  return (
    <div className={styles.line}>
      <div className={styles.control}>
        {children}
        {error ? (
          <p role="alert" className={styles.failed}>
            {error}
          </p>
        ) : null}
      </div>
      <div className={styles.saved} role="status">
        {note && !note.failed ? (
          <StampMark key={note.n} size="s">
            Saved
          </StampMark>
        ) : null}
      </div>
    </div>
  );
}

export function ReminderSettings() {
  const account = useAccount();
  const email = useSetting("emailReminders", account.emailReminders);
  const offsets = useSetting("defaultReminderOffsets", account.defaultReminderOffsets);
  return (
    <>
      <Line note={email.note} error={email.error}>
        <Switch
          label={
            <span className={styles.switchLabel}>
              Email reminders{" "}
              <span aria-hidden="true" className={styles.state}>
                {email.value ? "On" : "Off"}
              </span>
            </span>
          }
          hint="Reminders in the app stay on."
          checked={email.value}
          onChange={(event) => void email.save(event.target.checked)}
        />
      </Line>
      <Line note={offsets.note}>
        <ReminderPicker
          label="Remind me"
          hint="Used for new assignments, exams and events. You can change them each time."
          value={offsets.value}
          error={offsets.error}
          onChange={(next) => void offsets.save(next)}
        />
      </Line>
    </>
  );
}

export function CalendarSettings({ zones }: { zones: ZoneGroup[] }) {
  const account = useAccount();
  const zone = useSetting("timezone", account.timezone);
  const week = useSetting("weekStart", account.weekStart);
  return (
    <>
      <Line note={zone.note}>
        <Select
          label="Time zone"
          hint="Due times and reminders use this. What you already saved keeps its real moment and shows in the new time zone. All-day items keep their date."
          value={zone.value}
          error={zone.error}
          onChange={(event) => void zone.save(event.target.value)}
        >
          {zones.map(({ region, zones: list }) => (
            <optgroup key={region} label={region}>
              {list.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </Line>
      <Line note={week.note}>
        <Select
          label="First day of the week"
          value={week.value}
          error={week.error}
          onChange={(event) => void week.save(Number(event.target.value))}
        >
          {DAYS.map((day, index) => (
            <option key={day} value={index}>
              {day}
            </option>
          ))}
        </Select>
      </Line>
      <MinimumAttendance start={account.defaultMinAttendance} />
    </>
  );
}

/** Saved when the student leaves the field, or presses Enter. */
function MinimumAttendance({ start }: { start: number }) {
  const { note, error, setError, save, saved } = useSetting("defaultMinAttendance", start);
  const [text, setText] = useState(String(start));

  const finish = async () => {
    const value = toNumber(text) ?? Number.NaN;
    const checked = updateAccountInput.shape.defaultMinAttendance.safeParse(value);
    if (!checked.success) return setError(checked.error.issues[0]?.message);
    if (value === saved.current) return setText(String(value));
    await save(value);
    setText(String(saved.current));
  };
  return (
    <Line note={note}>
      <TextInput
        label="Minimum attendance for new courses (%)"
        inputMode="decimal"
        autoComplete="off"
        after="%"
        hint="Courses you already have do not change."
        value={text}
        error={error}
        onChange={(event) => {
          setText(event.target.value);
          setError(undefined);
        }}
        onBlur={() => void finish()}
        onKeyDown={(event) => {
          if (event.key === "Enter") void finish();
        }}
      />
    </Line>
  );
}
