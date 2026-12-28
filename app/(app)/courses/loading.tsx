import styles from "@/components/courses/courses.module.css";
import { Card } from "@/components/ui/Card";
import { Loading, Skeleton } from "@/components/ui/States";

export default function CoursesLoading() {
  return (
    <Loading label="Loading your courses" className={styles.page}>
      <div className={styles.head}>
        <Skeleton className="w-52 text-3xl" />
        <Skeleton shape="block" className="h-12 w-full sm:w-40" />
      </div>
      <div className={styles.grid}>
        {[0, 1, 2, 3].map((card) => (
          <div key={card} className={styles.place}>
            <Card pad="none" className={styles.course}>
              <Skeleton shape="block" className={styles.spine} />
              <div className={styles.name}>
                <Skeleton className="w-20" />
                <Skeleton className="w-3/4 text-xl" />
              </div>
              <div className={styles.grade}>
                <Skeleton shape="block" className="h-16 w-40" />
              </div>
              <div className={styles.foot}>
                <Skeleton shape="block" className="h-7 w-20" />
                <Skeleton className="w-full" />
              </div>
            </Card>
          </div>
        ))}
      </div>
    </Loading>
  );
}
