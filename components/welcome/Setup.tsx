"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { leaveTo } from "@/components/auth/visit";
import { prefersReducedMotion } from "@/components/motion/media";
import { DateStamp, type DateStampHandle } from "@/components/stamp/DateStamp";
import { StampMark } from "@/components/stamp/StampMark";
import { Button } from "@/components/ui/Button";
import { useAsyncButton } from "@/components/ui/useAsyncButton";
import { api, warmUp } from "@/lib/client/api";
import { formatDate } from "@/lib/logic";
import { CoursesStep } from "./CoursesStep";
import { DeadlineStep } from "./DeadlineStep";
import { LibraryCard } from "./LibraryCard";
import { TimesStep } from "./TimesStep";
import type { AddedCourse, AddedDeadline, StepHandle } from "./types";
import styles from "./welcome.module.css";

type StepName = "courses" | "times" | "deadline";

/** How long the last mark can be seen. */
const SEEN = 620;

export function Setup({ saved, today }: { saved: AddedCourse[]; today: string }) {
  const router = useRouter();
  const [courses, setCourses] = useState(saved);
  const [deadline, setDeadline] = useState<AddedDeadline | null>(null);
  /** The stamp shows what is due next: the date being chosen. */
  const [date, setDate] = useState(today);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  const next = useAsyncButton();
  const skip = useAsyncButton();
  const step = useRef<StepHandle>(null);
  const stamp = useRef<DateStampHandle>(null);
  const place = useRef<HTMLDivElement>(null);
  const landed = useRef<() => void>(undefined);
  useEffect(warmUp, []);

  // Without courses there is nothing to give class times to, so that step is left out.
  const steps: StepName[] = courses.length > 0 ? ["courses", "times", "deadline"] : ["courses", "deadline"];
  const wanted = useSearchParams().get("step");
  const index = wanted === "3" ? steps.length - 1 : wanted === "2" ? 1 : 0;
  const current = steps[index] ?? "courses";

  // A new step starts at its heading, for the eye and for a screen reader.
  const shown = useRef(current);
  useEffect(() => {
    if (shown.current === current) return;
    shown.current = current;
    scrollTo({ top: 0 });
    document.getElementById("step-title")?.focus({ preventScroll: true });
  }, [current]);

  /** Setup is over, and Today opens as a fresh page. */
  const leave = async (strike: boolean): Promise<boolean> => {
    setFailed(false);
    const answer = await api("PATCH", "/api/account", { onboarded: true });
    if (!answer.ok) {
      setFailed(true);
      return false;
    }
    if (strike) {
      // On a phone the stamp stands below the form.
      place.current?.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
      await new Promise<void>((resolve) => {
        landed.current = () => setTimeout(resolve, SEEN);
        stamp.current?.strike();
      });
    }
    return leaveTo("/dashboard");
  };

  const goOn = async (): Promise<boolean | void> => {
    setFailed(false);
    // Something half typed is saved first. When it cannot be, its own errors show and the student stays here.
    if (step.current && !(await step.current.saveTyped())) return false;
    if (index === steps.length - 1) return leave(true);
    history.pushState(null, "", `?step=${steps.length === 2 ? 3 : index + 2}`);
  };

  const change = (id: string, edit: (course: AddedCourse) => AddedCourse) =>
    setCourses((list) => list.map((course) => (course.id === id ? edit(course) : course)));

  const last = index === steps.length - 1;
  return (
    <div className={styles.setup}>
      <section key={current} aria-labelledby="step-title" className={`${styles.card} mat-card raise-m enter-settle`}>
        <p id="step-count" className={styles.progress}>
          Step {index + 1} of {steps.length}
        </p>
        {current === "courses" ? (
          <CoursesStep
            ref={step}
            onAdded={(course) => setCourses((list) => [...list, course])}
          />
        ) : current === "times" ? (
          <TimesStep
            ref={step}
            courses={courses}
            onAdded={(id, times) => change(id, (course) => ({ ...course, times: [...course.times, ...times] }))}
          />
        ) : (
          <DeadlineStep ref={step} courses={courses} today={today} onDate={(chosen) => setDate(chosen || today)} onAdded={setDeadline} />
        )}
      </section>

      <LibraryCard
        courses={courses}
        deadline={deadline}
        today={today}
        onDeleted={(id) => {
          setCourses((list) => list.filter((course) => course.id !== id));
          router.refresh();
        }}
        foot={
          !last ? undefined : done ? (
            <StampMark size="m" note={formatDate(today).slice(4)}>
              Done
            </StampMark>
          ) : null
        }
      >
        <div ref={place} className={styles.stamp} data-theme="dark" data-late={current === "deadline" ? "" : undefined}>
          <DateStamp
            ref={stamp}
            date={date}
            size="l"
            interactive
            rollIn
            onStrike={() => {
              if (!landed.current) return;
              setDone(true);
              landed.current();
            }}
          />
        </div>
      </LibraryCard>

      <div className={styles.end}>
        <p role="alert" className={styles.failed}>
          {failed ? "We could not save that. Try again." : null}
        </p>
        <div className={styles.buttons}>
          <Button variant="ghost" state={skip.state} onClick={() => void skip.run(() => leave(false))}>
            Skip setup
          </Button>
          <Button variant="accent" size="l" state={next.state} onClick={() => void next.run(goOn)}>
            {last ? "Finish" : "Next"}
          </Button>
        </div>
      </div>
    </div>
  );
}
