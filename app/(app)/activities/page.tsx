import type { Metadata } from "next";
import styles from "@/components/activities/activities.module.css";
import { ActivityPanels, ExportButton } from "@/components/activities/ActivityPanels";
import { Drawer } from "@/components/activities/Drawer";
import { AddButton } from "@/components/today/AddButton";
import { EmptyState } from "@/components/ui/States";
import { requireUser } from "@/lib/auth/require-user";
import { listActivities } from "@/lib/data/activities";

export const metadata: Metadata = { title: "Activities" };

export default async function ActivitiesPage() {
  const { id } = await requireUser();
  const activities = await listActivities(id);
  const some = activities.length > 0;
  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <h1 tabIndex={-1} className="enter-settle">
          Activities
        </h1>
        {some ? (
          <div className={styles.actions}>
            <AddButton kind="activity" accent />
            <ExportButton />
          </div>
        ) : null}
      </header>
      {some ? (
        <Drawer activities={activities} />
      ) : (
        <div className={`${styles.blank} enter-rise enter-1`}>
          <div className={styles.guess} aria-hidden="true">
            <span className="mat-card" />
            <span className="mat-card" />
            <span className="mat-card" />
          </div>
          <div className={`${styles.sheet} mat-card`}>
            <EmptyState title="No activities yet." actions={<AddButton kind="activity" accent />}>
              <p>Add a club, a competition, volunteering or a certificate. When you need a CV, the text is ready.</p>
            </EmptyState>
          </div>
        </div>
      )}
      <ActivityPanels activities={activities} />
    </div>
  );
}
