"use client";

import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import quick from "@/components/today/quick.module.css";
import { useQuickSave } from "@/components/today/useQuickSave";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { api } from "@/lib/client/api";
import type { AttendanceResult } from "@/lib/data/attendance";
import { formatDate } from "@/lib/logic/format";
import { attendanceSentence } from "@/lib/schemas/attendance";

type Status = "attended" | "missed";

const CHOICES: readonly { status: Status; word: string }[] = [
  { status: "attended", word: "Attended" },
  { status: "missed", word: "Missed" },
];

export type MarkClassProps = {
  courseId: string;
  meetingId: string;
  /** Local date, `YYYY-MM-DD`. The server refuses a day after today. */
  heldOn: string;
  record: { id: string; status: Status } | null;
  courseName: string;
  /** "09:00". In the spoken name, because a course can have two classes on one day. */
  time?: string;
  /** `Attended` is the one accent button in view, while nothing is marked. */
  accent?: boolean;
};

/**
 * `Attended` and `Missed` for one class on one day, one press each. Pressing the other one changes the mark, pressing
 * the same one again removes it. It fills the width it is given up to its own size; give it `width: 100%` around it.
 */
export function MarkClass({ courseId, meetingId, heldOn, record, courseName, time, accent = false }: MarkClassProps) {
  const recordId = useRef(record?.id);
  const [touched, setTouched] = useState(false);

  const { value, press, ahead, failed } = useQuickSave<Status | null, AttendanceResult | null>({
    saved: record?.status ?? null,
    send: async (status) => {
      if (status === null) {
        const removed = await api<AttendanceResult>("DELETE", `/api/attendance/${recordId.current}`);
        // Removed in another tab: that is what was asked for.
        return !removed.ok && removed.error.code === "not_found" ? { ok: true, data: null } : removed;
      }
      // The same class on the same day updates the mark that is there, so this also changes one.
      const marked = await api<AttendanceResult>("POST", `/api/courses/${courseId}/attendance`, { heldOn, status, meetingId });
      if (marked.ok) recordId.current = marked.data.record.id;
      return marked;
    },
    say: (status, answer) =>
      status === null || !answer
        ? { title: "Mark removed.", undo: true }
        : { title: `Marked as ${status}.`, description: attendanceSentence(answer.summary), undo: true },
  });

  useEffect(() => {
    if (record && !ahead) recordId.current = record.id;
  }, [ahead, record]);

  return (
    <div className={quick.pair} role="group" aria-label={time ? `${courseName}, ${time}` : courseName}>
      {CHOICES.map(({ status, word }) => (
        <Button
          key={status}
          size="s"
          variant={accent && status === "attended" ? "accent" : "secondary"}
          aria-pressed={value === status}
          aria-label={[word, courseName, formatDate(heldOn, heldOn), time].filter(Boolean).join(", ")}
          className={cx(quick.key, touched && value === status && quick.struck)}
          onClick={() => {
            setTouched(true);
            press(status, null);
          }}
        >
          <Check className={quick.tick} aria-hidden="true" />
          <span className={quick.word}>{word}</span>
        </Button>
      ))}
      {failed ? <span className={quick.slip}>Not saved. Try again.</span> : null}
    </div>
  );
}
