"use client";

import { Bell, BellOff } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useAccount } from "@/lib/client/account";
import type { EventReminder } from "@/lib/data/events";
import { offsetLabel, planReminders } from "@/lib/logic";
import styles from "./forms.module.css";
import { writtenMoment } from "./moments";
import { ReminderPicker } from "./ReminderPicker";
import { reminderSentence } from "./reminderWords";

export type ReminderSlipProps = {
  value: readonly number[];
  onChange: (next: number[]) => void;
  /** Null while there is no real date yet. */
  startsAt: Date | null;
  allDay: boolean;
  /** The saved ones, when editing. They say what really happened as long as the date is not changed. */
  saved?: readonly EventReminder[];
  error?: string;
};

/** One closed line in the form, "Reminders: 1 week, 1 day and 2 hours before", and the choices behind Change. */
export function ReminderSlip({ value, onChange, startsAt, allDay, saved, error }: ReminderSlipProps) {
  const { timezone, emailReminders } = useAccount();
  const [chosen, setChosen] = useState(false);
  const [now] = useState(() => new Date());
  const open = chosen || error !== undefined;

  const planned = startsAt ? planReminders({ startsAt, allDay }, value, timezone, now) : [];
  const lines = planned.map(({ offsetMinutes, remindAt, isPast }) => {
    const kept = saved?.find((one) => one.offsetMinutes === offsetMinutes && new Date(one.remindAt).getTime() === remindAt.getTime());
    return { offsetMinutes, remindAt, missed: kept ? kept.skippedAt !== null : isPast };
  });
  // A closed new form only shows what the student must know: a reminder that will not come.
  const shown = open || saved ? lines : lines.filter(({ missed }) => missed);

  return (
    <div className={`${styles.slip} mat-sunken`}>
      <div className={styles.slipHead}>
        <p>
          {value.length > 0 ? (
            <>
              <strong>Reminders:</strong> {reminderSentence(value, { allDay })}
            </>
          ) : (
            <strong>No reminders</strong>
          )}
        </p>
        <Button size="s" aria-expanded={open} aria-label={open ? "Close the reminders" : "Change the reminders"} onClick={() => setChosen(!open)}>
          {open ? "Close" : "Change"}
        </Button>
      </div>
      {open ? <ReminderPicker label="Reminders" value={value} onChange={onChange} allDay={allDay} error={error} /> : null}
      {/* Always there, so a screen reader hears it when a new date leaves a reminder behind. */}
      <div aria-live="polite" className={styles.news}>
        {shown.length > 0 ? (
          <ul className={styles.times}>
            {shown.map(({ offsetMinutes, remindAt, missed }) => (
              <li key={offsetMinutes} aria-atomic="true">
                {missed ? <BellOff aria-hidden="true" /> : <Bell aria-hidden="true" />}
                <span>
                  {offsetLabel(offsetMinutes, { allDay })}:{" "}
                  {missed ? "this time has passed, so it will not be sent." : writtenMoment(remindAt, false, timezone)}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {value.length > 0 && !emailReminders ? (
        <p className={styles.times}>You will see reminders in the app only. Email reminders are off in Settings.</p>
      ) : null}
    </div>
  );
}
