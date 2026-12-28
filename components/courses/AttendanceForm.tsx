"use client";

import { Check, X } from "lucide-react";
import { useState } from "react";
import { checkWith, FormFrame, useAfterSave, useSave, useValues, type Errors } from "@/components/forms/form";
import { DateTimeInput, Select, TextArea } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { useAccount } from "@/lib/client/account";
import { api } from "@/lib/client/api";
import { forgetCourses } from "@/lib/client/courses";
import type { AttendanceRecord, AttendanceResult } from "@/lib/data/attendance";
import type { Meeting } from "@/lib/data/courses";
import { formatMinute, localDate, weekdayOf } from "@/lib/logic";
import { attendanceInput } from "@/lib/schemas/attendance";
import { Tiles } from "./Tiles";
import { useMark } from "./useMark";

type Status = AttendanceRecord["status"];
type Values = { heldOn: string; status: Status | ""; meetingId: string; note: string };

const isDate = (text: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(text);

/** The class times that are held on this date. */
const heldThen = (meetings: readonly Meeting[], date: string): Meeting[] =>
  isDate(date)
    ? meetings
        .filter(
          ({ weekday, startsOn, endsOn }) =>
            weekday === weekdayOf(date) && (!startsOn || startsOn <= date) && (!endsOn || date <= endsOn),
        )
        .toSorted((a, b) => a.startMinute - b.startMinute)
    : [];

export function AttendanceForm({ courseId, record, records, meetings, onDone }: {
  courseId: string;
  /** Editing: the saved mark. Its class time stays as it is. */
  record?: AttendanceRecord;
  records: readonly AttendanceRecord[];
  meetings: readonly Meeting[];
  onDone: () => void;
}) {
  const { timezone } = useAccount();
  const [today] = useState(() => localDate(new Date(), timezone));
  const { announce } = useMark(courseId);
  const afterSave = useAfterSave();
  const markOf = (meetingId: string, date: string) =>
    meetingId ? records.find((one) => one.meetingId === meetingId && one.heldOn === date) : undefined;

  const { values, set, dirty } = useValues<Values>((typed) => {
    const date = typed.heldOn ?? record?.heldOn ?? today;
    const held = heldThen(meetings, date);
    return {
      heldOn: record?.heldOn ?? today,
      status: record?.status ?? "",
      // The first one of that day that is not marked yet.
      meetingId: record ? "" : ((held.find(({ id }) => !markOf(id, date)) ?? held[0])?.id ?? ""),
      note: record?.note ?? "",
    };
  });
  const held = record ? [] : heldThen(meetings, values.heldOn);
  const meetingId = held.some(({ id }) => id === values.meetingId) ? values.meetingId : "";

  const control = useSave({
    check: () => {
      const first: Errors = values.heldOn > today ? { heldOn: "Choose today or an earlier date." } : {};
      const body = { heldOn: values.heldOn, status: values.status || undefined, note: values.note, ...(meetingId && { meetingId }) };
      return checkWith(attendanceInput, body, {}, first);
    },
    send: (body) =>
      record
        ? api<AttendanceResult>("PATCH", `/api/attendance/${record.id}`, body, { stay: true })
        : api<AttendanceResult>("POST", `/api/courses/${courseId}/attendance`, body, { stay: true }),
    dirty,
    onSaved: (saved) => {
      forgetCourses();
      if (record && record.status === saved.record.status) toast({ title: "Changes saved." });
      else announce(saved, record ?? markOf(meetingId, values.heldOn));
      afterSave(onDone);
    },
  });

  const { errors } = control;
  const change = (next: Partial<Values>, ...also: string[]) => {
    set(next);
    control.touched([...Object.keys(next), ...also]);
  };

  return (
    <FormFrame control={control} saveLabel={record ? "Save changes" : "Save"}>
      <DateTimeInput
        label="Date"
        max={today}
        value={values.heldOn}
        error={errors.heldOn}
        // Another day has other class times, so the choice of one starts again.
        onChange={(event) => change({ heldOn: event.target.value, meetingId: undefined }, "meetingId")}
      />
      <Tiles<Status>
        legend="Were you there?"
        // The date is already today.
        autoFocus={!record}
        columns={2}
        options={[
          { value: "attended", label: "Attended", icon: <Check aria-hidden="true" /> },
          { value: "missed", label: "Missed", icon: <X aria-hidden="true" /> },
        ]}
        chosen={values.status ? [values.status] : []}
        error={errors.status}
        onChange={([status]) => change({ status })}
      />
      {held.length > 0 ? (
        <Select
          label="Class time"
          optional
          value={meetingId}
          error={errors.meetingId}
          onChange={(event) => change({ meetingId: event.target.value }, "heldOn")}
        >
          {held.map(({ id, startMinute, endMinute }) => {
            const mark = markOf(id, values.heldOn);
            return (
              <option key={id} value={id}>
                {formatMinute(startMinute)} to {formatMinute(endMinute)}
                {mark ? ` (${mark.status === "attended" ? "Attended" : "Missed"})` : ""}
              </option>
            );
          })}
          <option value="">No class time</option>
        </Select>
      ) : null}
      <TextArea label="Note" optional rows={2} value={values.note} error={errors.note} onChange={(event) => change({ note: event.target.value })} />
    </FormFrame>
  );
}
