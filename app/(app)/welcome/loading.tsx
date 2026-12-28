import { Card } from "@/components/ui/Card";
import { Loading, Skeleton } from "@/components/ui/States";
import styles from "@/components/welcome/welcome.module.css";

export default function WelcomeLoading() {
  return (
    <Loading label="Loading setup" className={styles.setup}>
      <Card pad="l" className={styles.card}>
        <Skeleton className="w-24" />
        <Skeleton className="mt-3 w-3/4 text-2xl" />
        <Skeleton className="mt-6 w-full" />
        <Skeleton shape="block" className="mt-8 h-12 w-full" />
      </Card>
    </Loading>
  );
}
