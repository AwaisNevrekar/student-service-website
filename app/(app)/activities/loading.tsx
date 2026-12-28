import styles from "@/components/activities/activities.module.css";
import { Loading, Skeleton } from "@/components/ui/States";

/** Two guide cards with their entries, the shape of a usual drawer. */
export default function ActivitiesLoading() {
  return (
    <Loading label="Loading your activities" className={styles.page}>
      <div className={styles.top}>
        <Skeleton className="w-60 text-3xl" />
        <div className={styles.actions}>
          <Skeleton shape="block" className="h-12 w-44 rounded-pill" />
          <Skeleton shape="block" className="h-12 w-28 rounded-pill" />
        </div>
      </div>
      <div className={styles.filter}>
        {["w-14", "w-40", "w-28", "w-32"].map((width) => (
          <Skeleton key={width} shape="block" className={`h-11 flex-none rounded-pill ${width}`} />
        ))}
      </div>
      <ul className={styles.drawer} aria-hidden="true">
        {[0, 3].map((slot) => (
          <li key={slot} className={styles.guide} data-slot={slot}>
            <div className={`${styles.tab} mat-card`}>
              <Skeleton className="w-36" />
            </div>
            <div className={`${styles.sheet} mat-card`}>
              {[0, 1].map((entry) => (
                <div key={entry} className={styles.entry}>
                  <div className={styles.what}>
                    <Skeleton className="w-3/4" />
                    <Skeleton className="w-1/2" />
                  </div>
                  <div className={styles.period}>
                    <Skeleton className="w-24" />
                  </div>
                  <div className={styles.points}>
                    <Skeleton className="w-full" />
                    <Skeleton className="w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </Loading>
  );
}
