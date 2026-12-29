"use client";

import { ClockAlert, FileQuestion } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { EVENT_NAMES } from "@/components/forms/eventNames";
import { FormSheet, useFormSheet } from "@/components/forms/FormSheet";
import { KIND_ICONS } from "@/components/forms/kinds";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState, Loading, Skeleton } from "@/components/ui/States";
import { StatusTag } from "@/components/ui/Status";
import { useAccount } from "@/lib/client/account";
import { api, type ApiFailure } from "@/lib/client/api";
import { closePanel } from "@/lib/client/panel";
import type { EventWithReminders } from "@/lib/data/events";
import { relativeDayLabel } from "@/lib/logic";
import { DoneButton, useDoneMarks } from "./DoneButton";
import styles from "./event.module.css";
import { isPastDue } from "./state";

export const loadForm = () => import("@/components/forms/EventForm");
const EventForm = dynamic(() => loadForm().then((file) => file.EventForm), { ssr: false, loading: () => <Bones /> });

/** `id` null closes it. The sheet stays, and what is inside starts afresh every time it opens. */
export function EventSheet({ id }: { id: string | null }) {
  /** The last one that was read. Before that, nobody knows what kind it is. */
  const [read, setRead] = useState<Pick<EventWithReminders, "id" | "type"> | null>(null);
  const title = read && read.id === id ? `Edit ${EVENT_NAMES[read.type].toLowerCase()}` : "Edit";
  return (
    <FormSheet open={id !== null} onClose={closePanel} title={title}>
      {id !== null ? <Details key={id} id={id} onRead={setRead} /> : null}
    </FormSheet>
  );
}

function Details({ id, onRead }: { id: string; onRead: (event: EventWithReminders) => void }) {
  const sheet = useFormSheet();
  const [event, setEvent] = useState<EventWithReminders | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    const stop = new AbortController();
    void api<EventWithReminders>("GET", `/api/events/${id}`, undefined, { signal: stop.signal }).then((answer) => {
      if (answer.ok) {
        setEvent(answer.data);
        onRead(answer.data);
      } else if (answer.error.code !== "aborted") setError(answer.error);
    });
    return () => stop.abort();
  }, [id, onRead, round]);

  // The page behind still shows something that is gone, so it is read again.
  const gone = error?.code === "not_found";
  const refreshOnClose = sheet?.refreshOnClose;
  useEffect(() => {
    if (gone) refreshOnClose?.();
  }, [gone, refreshOnClose]);

  if (event) {
    return (
      <>
        <Summary event={event} />
        <EventForm event={event} onDone={closePanel} />
      </>
    );
  }
  if (gone) {
    return (
      <EmptyState title="We could not find this." icon={<FileQuestion />} actions={<Button onClick={closePanel}>Close</Button>}>
        <p role="alert">It may have been deleted.</p>
      </EmptyState>
    );
  }
  if (error) {
    return (
      <ErrorState
        title="We could not load this item."
        actions={
          <Button
            variant="accent"
            onClick={() => {
              setError(null);
              setRound(round + 1);
            }}
          >
            Try again
          </Button>
        }
      >
        <p>Check your connection and try again.</p>
      </ErrorState>
    );
  }
  return <Bones label="Loading" />;
}

/** What it is, when it is, and whether it is done. */
function Summary({ event }: { event: EventWithReminders }) {
  const { timezone } = useAccount();
  const [now] = useState(() => new Date());
  // What was pressed since the event was read counts, also while the sheet closes and the page catches up.
  const mark = useDoneMarks().get(event.id);
  const [markBefore] = useState(mark);
  const done = mark !== undefined && mark !== markBefore ? mark : event.completedAt !== null;
  const Icon = KIND_ICONS[event.type];
  return (
    <div className={styles.summary}>
      <p className={styles.kind}>
        <Icon aria-hidden="true" />
        <span>
          <strong>{EVENT_NAMES[event.type]}</strong>
          <span className={styles.when}>{relativeDayLabel(new Date(event.startsAt), now, timezone)}</span>
        </span>
      </p>
      {!done && isPastDue({ ...event, completedAt: null }, now, timezone) ? (
        <StatusTag tone="strong" icon={<ClockAlert />}>
          Past due
        </StatusTag>
      ) : null}
      {event.type === "assignment" ? <DoneButton eventId={event.id} title={event.title} done={done} /> : null}
    </div>
  );
}

/** The shape of the form, so nothing moves when it is there. */
function Bones({ label }: { label?: string }) {
  const bones = (
    <div className={styles.bones}>
      <Skeleton shape="block" className="h-11 w-3/5" />
      {["w-full", "w-full", "w-2/3", "w-full"].map((width, i) => (
        <div key={i}>
          <Skeleton className="w-24" />
          <Skeleton shape="block" className={`mt-2 h-12 ${width}`} />
        </div>
      ))}
    </div>
  );
  return label ? <Loading label={label}>{bones}</Loading> : bones;
}
