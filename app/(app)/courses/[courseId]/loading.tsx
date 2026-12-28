import styles from "@/components/courses/course.module.css";
import { Card } from "@/components/ui/Card";
import { Loading, Skeleton } from "@/components/ui/States";

export default function CourseLoading() {
  return (
    <Loading label="Loading this course" className={styles.page}>
      <div className={styles.top}>
        <div className={`${styles.cover} mat-cloth raise-m`} data-theme="dark">
          <div className={styles.title}>
            <Skeleton className="w-24" />
            <Skeleton className="w-72 max-w-full text-3xl" />
          </div>
        </div>
        <div className={styles.tabs}>
          <Skeleton shape="block" className="h-12 w-full max-w-96 !rounded-pill" />
        </div>
      </div>
      <div className={styles.columns}>
        <Skeleton shape="block" className="h-[34rem] w-full" />
        <Card raise="m" pad="m">
          <Skeleton className="w-40 text-2xl" />
          {[0, 1, 2, 3, 4].map((row) => (
            <Skeleton key={row} shape="block" className="mt-5 h-14 w-full" />
          ))}
        </Card>
      </div>
    </Loading>
  );
}
