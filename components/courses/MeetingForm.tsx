"use client";

import { useState } from "react";
import { DeleteButton } from "@/components/forms/DeleteButton";
import { checkWith, FormFrame, MoreOptions, useAfterSave, useSave, useValues, type Errors } from "@/components/forms/form";
import { later } from "@/components/forms/moments";
import { DateTimeInput, TextInput } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { useAccount } from "@/lib/client/account";
import { api, type ApiFailure, type ApiResult } from "@/lib/client/api";
import { forgetCourses } from "@/lib/client/courses";
import type { Meeting } from "@/lib/data/courses";
import { formatMinute } from "@/lib/logic";
import { meetingInput } from "@/lib/schemas/courses";
import formStyles from "@/components/forms/forms.module.css";
import styles from "./panels.module.css";
import { Tiles } from "./Tiles";
import { DAY_NAMES, joined, shortDay, weekFrom } from "./words";

type Values = {
  days: number[];
  /** "HH:MM" */
  startTime: string;
  endTime: string;
  location: string;
  startsOn: string;
  endsOn: string;
};

const DAY = 24 * 60;
const minuteOf = (time: string): number => (/^\d{2}:\d{2}/.test(time) ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) : Number.NaN);
/** 00:00 as an end is the end of the day. */
const endOf = (time: string): number => minuteOf(time) || (time ? DAY : Number.NaN);

export function MeetingForm({ courseId, meeting, onDone }: {
  courseId: string;
  /** Editing: the saved class time. */
  meeting?: Meeting;
  onDone: () => void;
}) {
  const { weekStart } = useAccount();
  const afterSave = useAfterSave();
  const week = weekFrom(weekStart);
  /** The days that did not save, when others did. */
  const [partly, setPartly] = useState<ApiFailure | null>(null);

  const { values, set, dirty } = useValues<Values>((typed) => {
    const startTime = meeting ? formatMinute(meeting.startMinute) : "09:00";
    const length = meeting ? meeting.endMinute - meeting.startMinute : 60;
    return {
      days: meeting ? [meeting.weekday] : [],
      startTime,
      // Moves with the start, and keeps the length.
      endTime:
        meeting && (typed.startTime === undefined || typed.startTime === startTime)
          ? formatMinute(meeting.endMinute % DAY)
          : later(typed.startTime ?? startTime, length),
      location: meeting?.location ?? "",
      startsOn: meeting?.startsOn ?? "",
      endsOn: meeting?.endsOn ?? "",
    };
  });
  const days = week.filter((day) => values.days.includes(day));
  const { startsOn, endsOn } = values;

  const control = useSave({
    check: () => {
      const first: Errors = days.length === 0 ? { weekday: "Choose at least one day." } : {};
      return checkWith(
        meetingInput,
        {
          weekday: days[0] ?? 0,
          startMinute: minuteOf(values.startTime),
          endMinute: endOf(values.endTime),
          location: values.location,
          ...(startsOn && { startsOn }),
          ...(endsOn && { endsOn }),
        },
        {},
        first,
      );
    },
    send: async (body): Promise<ApiResult<number[]>> => {
      setPartly(null);
      if (meeting) {
        const change = { ...body, startsOn: startsOn || null, endsOn: endsOn || null };
        const answer = await api<Meeting>("PATCH", `/api/meetings/${meeting.id}`, change, { stay: true });
        return answer.ok ? { ok: true, data: days } : answer;
      }
      // One call for each day. What was saved leaves the form, so trying again cannot add it twice.
      const saved: number[] = [];
      let problem: ApiFailure | null = null;
      for (const weekday of days) {
        const answer = await api<Meeting>("POST", `/api/courses/${courseId}/meetings`, { ...body, weekday }, { stay: true });
        if (answer.ok) saved.push(weekday);
        else problem ??= answer.error;
      }
      if (!problem) return { ok: true, data: saved };
      if (saved.length > 0) {
        const left = days.filter((day) => !saved.includes(day));
        forgetCourses();
        afterSave();
        set({ days: left });
        const names = (some: number[]) => joined(some.map((day) => DAY_NAMES[day] ?? ""));
        const again = problem.code === "limit_reached" ? problem.message : `Try again for ${left.length === 1 ? "that one" : "those"}.`;
        setPartly({
          ...problem,
          message: `${names(saved)} ${saved.length === 1 ? "was" : "were"} saved. ${names(left)} ${left.length === 1 ? "was" : "were"} not. ${again}`,
        });
      }
      return { ok: false, error: problem };
    },
    dirty,
    onSaved: (saved) => {
      forgetCourses();
      toast({ title: meeting ? "Changes saved." : `Class times added for ${joined(saved.map((day) => DAY_NAMES[day] ?? ""))}.` });
      afterSave(onDone);
    },
  });

  const { errors } = control;
  const change = (next: Partial<Values>, ...names: string[]) => {
    set(next);
    setPartly(null);
    control.touched(names);
  };

  return (
    <FormFrame
      control={partly && control.failure ? { ...control, failure: partly } : control}
      saveLabel={meeting ? "Save changes" : "Save"}
      extra={
        meeting ? (
          <DeleteButton
            path={`/api/meetings/${meeting.id}`}
            title="Delete this class time?"
            text="It goes away from Today and your calendar. Classes you already marked stay in your attendance."
            done="Class time deleted."
            onDone={() => {
              forgetCourses();
              onDone();
            }}
          />
        ) : undefined
      }
    >
      <Tiles
        legend={meeting ? "Day" : "Days"}
        many={!meeting}
        columns={7}
        options={week.map((day) => ({ value: day, label: shortDay(day), name: DAY_NAMES[day] }))}
        chosen={values.days}
        hint={meeting ? undefined : "Choose every day with this same time."}
        error={errors.weekday}
        onChange={(next) => change({ days: next }, "weekday")}
      />
      <div className={formStyles.pair}>
        <DateTimeInput
          label="Starts"
          kind="time"
          value={values.startTime}
          error={errors.startMinute}
          onChange={(event) => change({ startTime: event.target.value }, "startMinute", "endMinute")}
        />
        <DateTimeInput
          label="Ends"
          kind="time"
          value={values.endTime}
          error={errors.endMinute}
          onChange={(event) => change({ endTime: event.target.value }, "endMinute")}
        />
      </div>
      <MoreOptions
        names={["location", "startsOn", "endsOn"]}
        errors={errors}
        startOpen={Boolean(meeting?.location || meeting?.startsOn || meeting?.endsOn)}
      >
        <TextInput
          label="Location"
          optional
          autoComplete="off"
          value={values.location}
          error={errors.location}
          onChange={(event) => change({ location: event.target.value }, "location")}
        />
        <div>
          <div className={styles.dates}>
            <DateTimeInput
              label="First class"
              optional
              value={startsOn}
              error={errors.startsOn}
              onChange={(event) => change({ startsOn: event.target.value }, "startsOn", "endsOn")}
            />
            <DateTimeInput
              label="Last class"
              optional
              value={endsOn}
              error={errors.endsOn}
              onChange={(event) => change({ endsOn: event.target.value }, "endsOn")}
            />
          </div>
          <p className={formStyles.note}>Leave empty if the class goes on all term.</p>
        </div>
      </MoreOptions>
    </FormFrame>
  );
}
