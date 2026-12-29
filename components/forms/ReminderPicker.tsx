"use client";

import { Check, Plus } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Select, TextInput } from "@/components/ui/Field";
import { offsetLabel } from "@/lib/logic";
import { MAX_REMINDERS, newEvent } from "@/lib/schemas/events";
import { toNumber } from "./form";
import styles from "./forms.module.css";
import { QUICK_OFFSETS } from "./reminderWords";

const UNITS = { minutes: 1, hours: 60, days: 1440 } as const;
type Unit = keyof typeof UNITS;

const TOO_MANY = `You can set up to ${MAX_REMINDERS} reminders.`;
const TWICE = "You already have this reminder.";

export type ReminderPickerProps = {
  /** Minutes before the start. */
  value: readonly number[];
  onChange: (next: number[]) => void;
  /** Names the group: "Reminders" on an item, "Remind me" in Settings. */
  label: string;
  hint?: string;
  /** All-day items count back from 09:00, so "At the time" reads "On the day at 09:00". */
  allDay?: boolean;
  /** From the server, or from the form's own check. */
  error?: string;
};

/** Up to 5 reminders: six quick choices, and any other time up to 30 days. Used by Add, the event panel and Settings. */
export function ReminderPicker({ value, onChange, label, hint, allDay = false, error }: ReminderPickerProps) {
  const id = useId();
  const [other, setOther] = useState(false);
  const [amount, setAmount] = useState("");
  const [unit, setUnit] = useState<Unit>("days");
  const [problem, setProblem] = useState<{ field: "group" | "amount"; text: string } | null>(null);
  /** Takes the focus when the control that had it goes away. */
  const otherButton = useRef<HTMLButtonElement>(null);

  const put = (offset: number): string | null => {
    if (value.includes(offset)) return TWICE;
    if (value.length >= MAX_REMINDERS) return TOO_MANY;
    onChange([...value, offset].sort((a, b) => b - a));
    return null;
  };
  const toggle = (offset: number) => {
    setProblem(null);
    if (value.includes(offset)) {
      // A time that is not one of the quick ones has no button any more once it is off.
      if (!QUICK_OFFSETS.some((one) => one === offset)) otherButton.current?.focus();
      onChange(value.filter((one) => one !== offset));
    } else {
      const text = put(offset);
      if (text) setProblem({ field: "group", text });
    }
  };
  const addOther = () => {
    const minutes = (toNumber(amount) ?? Number.NaN) * UNITS[unit];
    // The route's own rule for one offset, with its words.
    const checked = newEvent.shape.reminderOffsets.safeParse([minutes]);
    const text = checked.success ? put(minutes) : (checked.error.issues[0]?.message ?? "Enter a number.");
    setProblem(text ? { field: "amount", text } : null);
    if (text) return;
    otherButton.current?.focus();
    setAmount("");
    setOther(false);
  };

  // Chosen times that are not one of the quick ones get a button of their own.
  const shown = [...new Set([...QUICK_OFFSETS, ...value])].sort((a, b) => a - b);
  const groupError = problem?.field === "group" ? problem.text : error;

  return (
    <fieldset className={styles.group} data-invalid={groupError ? "" : undefined} aria-describedby={`${id}-note`}>
      <legend className={styles.legend}>{label}</legend>
      <div className={styles.chips}>
        {shown.map((offset) => {
          const on = value.includes(offset);
          return (
            <Button key={offset} size="s" aria-pressed={on} iconStart={on ? <Check /> : undefined} onClick={() => toggle(offset)}>
              {offsetLabel(offset, { allDay })}
            </Button>
          );
        })}
        <Button ref={otherButton} size="s" iconStart={<Plus />} aria-expanded={other} onClick={() => setOther(!other)}>
          Other time
        </Button>
      </div>
      {other ? (
        <div
          className={styles.other}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement)) return;
            event.preventDefault(); // Enter adds the time here, it does not save the form
            addOther();
          }}
        >
          <TextInput
            label="Other time"
            inputMode="numeric"
            value={amount}
            autoFocus
            error={problem?.field === "amount" ? problem.text : undefined}
            onChange={(event) => setAmount(event.target.value)}
          />
          <Select label="Unit" value={unit} onChange={(event) => setUnit(event.target.value as Unit)}>
            {Object.keys(UNITS).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </Select>
          <Button className={styles.otherAdd} onClick={addOther}>
            Add
          </Button>
        </div>
      ) : null}
      <p id={`${id}-note`} className={styles.note} aria-live="polite" data-error={groupError ? "" : undefined}>
        {groupError ?? hint}
      </p>
    </fieldset>
  );
}
