import { Suspense } from "react";
import { EventPanel } from "@/components/event/EventPanel";
import { Attendance } from "@/components/today/Attendance";
import { Classes } from "@/components/today/Classes";
import { Deadlines } from "@/components/today/Deadlines";
import { EmptyDay } from "@/components/today/EmptyDay";
import { Grades } from "@/components/today/Grades";
import { mostly, openDay } from "@/components/today/load";
import { RecentActivities } from "@/components/today/RecentActivities";
import { waiting } from "@/components/today/Section";
import styles from "@/components/today/today.module.css";
import { requireUser } from "@/lib/auth/require-user";

export default async function TodayPage() {
  const { id, timezone } = await requireUser();
  const day = openDay(id);
  await mostly(day);
  return (
    <>
      <div className={`${styles.card} mat-card raise-l`} data-day-card="">
        <Suspense fallback={waiting.classes}>
          <Classes day={day} timezone={timezone} />
        </Suspense>
        <Suspense fallback={waiting.deadlines}>
          <Deadlines day={day} timezone={timezone} />
        </Suspense>
        <Suspense>
          <EmptyDay day={day} />
        </Suspense>
      </div>
      <div className={styles.cover} data-theme="dark">
        <Suspense fallback={waiting.attendance}>
          <Attendance day={day} />
        </Suspense>
        <Suspense fallback={waiting.grades}>
          <Grades day={day} />
        </Suspense>
        <Suspense fallback={waiting.activities}>
          <RecentActivities day={day} />
        </Suspense>
      </div>
      <EventPanel />
    </>
  );
}
